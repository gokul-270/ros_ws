"""ROS graph inspection server. Bind to loopback by default."""
import argparse
from collections import deque
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import threading
import time
from urllib.parse import urlparse, parse_qs

import rclpy
from rclpy.node import Node
from rclpy.qos import qos_profile_sensor_data, qos_profile_system_default
from rosidl_runtime_py.utilities import get_message
from rosidl_runtime_py.convert import message_to_ordereddict
from rclpy.serialization import serialize_message
import base64
import struct
import zlib
from rosidl_runtime_py.utilities import get_service, get_action
from rosidl_runtime_py.set_message import set_message_fields
from rclpy.action import ActionClient
from rcl_interfaces.srv import ListParameters, GetParameters, SetParameters
from rcl_interfaces.msg import Parameter
from rclpy.parameter import Parameter as PyParameter
from tf2_msgs.msg import TFMessage
from rclpy.qos import QoSProfile, DurabilityPolicy

STATIC = Path(__file__).parent / 'static'

class Graph(Node):
    def __init__(self):
        super().__init__('ros_graph_3d')
        self.lock = threading.Lock()
        self.samples = {}
        self.subscription = None
        self.selected = None
        self.error = None
        self.transforms = {}
        self.goals = {}
        self.tf_sub = self.create_subscription(TFMessage, '/tf', self.on_tf, qos_profile_sensor_data)
        self.static_tf_sub = self.create_subscription(TFMessage, '/tf_static', self.on_tf, QoSProfile(depth=1, durability=DurabilityPolicy.TRANSIENT_LOCAL))

    def on_tf(self, msg):
        with self.lock:
            for t in msg.transforms:
                self.transforms[t.child_frame_id] = message_to_ordereddict(t)

    def wait(self, future):
        event = threading.Event()
        future.add_done_callback(lambda _: event.set())
        if not event.wait(8): raise TimeoutError('ROS request timed out')
        return future.result()

    def call(self, name, typ, fields):
        cls = get_service(typ)
        client = self.create_client(cls, name)
        try:
            if not client.wait_for_service(timeout_sec=2): raise RuntimeError('Service unavailable')
            req = cls.Request(); set_message_fields(req, fields)
            return message_to_ordereddict(self.wait(client.call_async(req)))
        finally: self.destroy_client(client)

    def parameters(self, name):
        listed = self.call(name.rstrip('/')+'/list_parameters', 'rcl_interfaces/srv/ListParameters', {'depth':0})
        names = listed['result']['names']
        values = self.call(name.rstrip('/')+'/get_parameters', 'rcl_interfaces/srv/GetParameters', {'names':names})
        return dict(zip(names, values['values']))

    def operate(self, data):
        op = data['operation']
        if op == 'service': return self.call(data['name'], data['type'], data.get('fields',{}))
        if op == 'parameter':
            param = PyParameter(data['parameter'], value=data['value']).to_parameter_msg()
            return self.call(data['name'].rstrip('/')+'/set_parameters','rcl_interfaces/srv/SetParameters',{'parameters':[message_to_ordereddict(param)]})
        if op == 'goal':
            cls = get_action(data['type']); client = ActionClient(self, cls, data['name'])
            if not client.wait_for_server(timeout_sec=2): raise RuntimeError('Action unavailable')
            goal=cls.Goal(); set_message_fields(goal,data.get('fields',{}))
            handle=self.wait(client.send_goal_async(goal))
            key=str(time.time_ns()); self.goals[key]=(client,handle)
            if not handle.accepted: return {'accepted':False}
            future=handle.get_result_async()
            self.goals[key]=(client,handle,future)
            return {'accepted':True,'id':key}
        if op == 'cancel':
            return message_to_ordereddict(self.wait(self.goals[data['id']][1].cancel_goal_async()))
        raise ValueError('Unknown operation')

    def select(self, topic, msgtype):
        if (topic, msgtype) == self.selected:
            return
        if self.subscription:
            self.destroy_subscription(self.subscription)
            self.subscription = None
        self.selected = (topic, msgtype)
        with self.lock:
            self.samples = {'times': deque(maxlen=100), 'sizes': deque(maxlen=100), 'message': None, 'image': None}
            self.error = None
        try:
            cls = get_message(msgtype)
            def callback(msg):
                size = len(serialize_message(msg))
                image = None
                if msgtype == 'sensor_msgs/msg/CompressedImage' and ('jpeg' in msg.format.lower() or 'png' in msg.format.lower()):
                    mime = 'image/png' if 'png' in msg.format.lower() else 'image/jpeg'
                    image = 'data:' + mime + ';base64,' + base64.b64encode(bytes(msg.data)).decode('ascii')
                if msgtype == 'sensor_msgs/msg/Image' and msg.encoding in ('rgb8','bgr8','mono8') and msg.width*msg.height <= 4000000:
                    channels=1 if msg.encoding=='mono8' else 3
                    data=bytes(msg.data); rows=[]
                    for y in range(msg.height):
                        row=data[y*msg.step:y*msg.step+msg.width*channels]
                        if msg.encoding=='bgr8': row=bytes(c for i in range(0,len(row),3) for c in row[i:i+3][::-1])
                        rows.append(b'\x00'+row)
                    def chunk(k,v): return struct.pack('!I',len(v))+k+v+struct.pack('!I',zlib.crc32(k+v)&0xffffffff)
                    png=b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',struct.pack('!IIBBBBB',msg.width,msg.height,8,0 if channels==1 else 2,0,0,0))+chunk(b'IDAT',zlib.compress(b''.join(rows)))+chunk(b'IEND',b'')
                    image='data:image/png;base64,'+base64.b64encode(png).decode()
                value = message_to_ordereddict(msg)
                # Restrict payloads from images and other large arrays.
                def trim(v):
                    if isinstance(v, dict): return {k: trim(x) for k, x in v.items()}
                    if isinstance(v, (list, tuple)):
                        return [trim(x) for x in v[:30]] + ([f'… {len(v)-30} more items'] if len(v)>30 else [])
                    if isinstance(v, bytes): return f'<{len(v)} bytes>'
                    return v
                with self.lock:
                    self.samples['times'].append(time.monotonic())
                    self.samples['sizes'].append(size)
                    self.samples['image'] = image
                    self.samples['message'] = trim(value)
            infos = self.get_publishers_info_by_topic(topic)
            # Sensor data subscriptions accept both reliable and best-effort publishers.
            qos = qos_profile_sensor_data if infos else qos_profile_system_default
            self.subscription = self.create_subscription(cls, topic, callback, qos)
        except Exception as e:
            with self.lock: self.error = str(e)

    def graph(self):
        nodes=[]
        for name, ns in self.get_node_names_and_namespaces():
            full = (ns.rstrip('/') + '/' + name) if ns != '/' else '/' + name
            try:
                pubs=self.get_publisher_names_and_types_by_node(name,ns)
                subs=self.get_subscriber_names_and_types_by_node(name,ns)
                services=self.get_service_names_and_types_by_node(name,ns)
                clients=self.get_client_names_and_types_by_node(name,ns)
                nodes.append({'name':full,'publishers':dict(pubs),'subscribers':dict(subs),'services':dict(services),'clients':dict(clients)})
            except Exception: continue
        topics=[{'name':n,'types':t} for n,t in self.get_topic_names_and_types()]
        services=[{'name':n,'types':t} for n,t in self.get_service_names_and_types()]
        actions=sorted({x['name'].split('/_action/')[0] for x in topics+services if '/_action/' in x['name']})
        return {'nodes':nodes,'topics':topics,'services':services,'actions':actions,'domain':self.context and __import__('os').environ.get('ROS_DOMAIN_ID','0')}

    def inspect(self, topic, typ):
        self.select(topic, typ)
        def endpoints(infos):
            return [{'node': (i.node_namespace.rstrip('/') + '/' + i.node_name), 'qos': str(i.qos_profile)} for i in infos]
        with self.lock:
            times=list(self.samples.get('times',[])); sizes=list(self.samples.get('sizes',[])); msg=self.samples.get('message'); image=self.samples.get('image'); err=self.error
        rate=(len(times)-1)/(times[-1]-times[0]) if len(times)>1 and times[-1]>times[0] and time.monotonic()-times[-1]<3 else 0
        return {'name':topic,'type':typ,'sequence':times[-1] if times else None,'rate':round(rate,2),'bandwidth':round(rate * sum(sizes) / len(sizes), 2) if sizes else 0,'average_size':round(sum(sizes)/len(sizes),2) if sizes else 0,'image':image,'message':msg,'error':err,'publishers':endpoints(self.get_publishers_info_by_topic(topic)), 'subscribers':endpoints(self.get_subscriptions_info_by_topic(topic))}

def main():
    parser=argparse.ArgumentParser(); parser.add_argument('--host',default='127.0.0.1'); parser.add_argument('--port',type=int,default=8765)
    args=parser.parse_args(); rclpy.init(); node=Graph(); executor=rclpy.executors.MultiThreadedExecutor(); executor.add_node(node)
    spin=threading.Thread(target=executor.spin,daemon=True); spin.start()
    class Handler(BaseHTTPRequestHandler):
        def do_GET(self):
            u=urlparse(self.path)
            try:
                if u.path=='/api/graph': content=json.dumps(node.graph()).encode(); mime='application/json'
                elif u.path=='/api/topic':
                    q=parse_qs(u.query); content=json.dumps(node.inspect(q['name'][0],q['type'][0]),default=str).encode(); mime='application/json'
                elif u.path=='/api/tf':
                    with node.lock: content=json.dumps(list(node.transforms.values())).encode()
                    mime='application/json'
                elif u.path=='/api/parameters':
                    content=json.dumps(node.parameters(parse_qs(u.query)['name'][0])).encode(); mime='application/json'
                elif u.path=='/api/result':
                    goal=node.goals[parse_qs(u.query)['id'][0]]
                    content=json.dumps(message_to_ordereddict(goal[2].result()) if goal[2].done() else {'pending':True}).encode(); mime='application/json'
                elif u.path in ('/','/app.js','/style.css','/scene.js','/three.module.js'):
                    f=STATIC/('index.html' if u.path=='/' else u.path[1:]); content=f.read_bytes(); mime={'html':'text/html','js':'text/javascript','css':'text/css'}[f.suffix[1:]]
                else: self.send_error(404); return
                self.send_response(200); self.send_header('Content-Type',mime+'; charset=utf-8'); self.send_header('Cache-Control','no-store'); self.end_headers(); self.wfile.write(content)
            except Exception as e: self.send_error(500,str(e))
        def do_POST(self):
            try:
                length=int(self.headers.get('Content-Length','0'))
                if length > 65536: raise ValueError('Request too large')
                result=node.operate(json.loads(self.rfile.read(length)))
                body=json.dumps(result).encode(); self.send_response(200); self.send_header('Content-Type','application/json'); self.end_headers(); self.wfile.write(body)
            except Exception as e:
                body=json.dumps({'error':str(e)}).encode(); self.send_response(400); self.send_header('Content-Type','application/json'); self.end_headers(); self.wfile.write(body)
        def log_message(self,*args): pass
    class DashboardServer(ThreadingHTTPServer):
        allow_reuse_address = True

    server=DashboardServer((args.host,args.port),Handler)
    print(f'ROS Graph 3D: http://{args.host}:{args.port}',flush=True)
    try: server.serve_forever()
    except KeyboardInterrupt: pass
    finally: server.server_close(); executor.shutdown(); node.destroy_node(); rclpy.try_shutdown()

if __name__ == '__main__':
    main()

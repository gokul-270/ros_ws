import math
import threading
import rclpy
from rclpy.node import Node
from rclpy.executors import MultiThreadedExecutor
from rclpy.action import ActionClient, ActionServer
from std_msgs.msg import String, Float32
from geometry_msgs.msg import Twist, TransformStamped
from sensor_msgs.msg import CameraInfo, Image
from nav_msgs.msg import Odometry
from tf2_ros import TransformBroadcaster
from std_srvs.srv import Trigger
from simulation_interfaces.action import SimulateSteps

class Sensor(Node):
    def __init__(self):
        super().__init__('lidar_driver'); self.declare_parameter('scan_range', 12.0); self.pub=self.create_publisher(Float32,'/lidar/scan',10); self.i=0; self.create_timer(.1,self.tick)
    def tick(self):
        self.i+=1; m=Float32(); m.data=5+math.sin(self.i/10); self.pub.publish(m)
class Navigation(Node):
    def __init__(self):
        super().__init__('navigation'); self.pub=self.create_publisher(Twist,'/cmd_vel',10); self.create_subscription(Float32,'/lidar/scan',self.scan,10); self.create_service(Trigger,'/demo/reset',self.reset); self.create_subscription(Float32,'/perception/objects',self.on_perception,10); self.action=ActionServer(self,SimulateSteps,'/demo/plan',self.plan)
    def scan(self,msg):
        m=Twist(); m.linear.x=.2 if msg.data>4.5 else 0.; self.pub.publish(m)
        self.create_subscription(Odometry, '/odom', self.on_odometry, 10)

    def on_odometry(self, message):
        self.last_odometry = message.pose.pose.position.x

    def on_perception(self,msg): self.last_detection=msg.data
    def reset(self,req,res): res.success=True; res.message='Navigation reset'; return res
    async def plan(self,goal):
        steps=min(goal.request.steps, 20)
        for i in range(steps):
            feedback=SimulateSteps.Feedback(); feedback.completed_steps=i+1; feedback.remaining_steps=steps-i-1; goal.publish_feedback(feedback)
        goal.succeed(); result=SimulateSteps.Result(); result.result.result=1; return result

class Robot(Node):
    def __init__(self):
        super().__init__('robot_base'); self.pub=self.create_publisher(String,'/demo/status',10); self.create_subscription(Twist,'/drive/command',self.cmd,10); self.create_timer(1.,self.status); self.speed=0.
        self.odom = self.create_publisher(Odometry, '/odom', 10)
        self.broadcaster = TransformBroadcaster(self)
        self.position = 0.0
        self.create_timer(.1, self.publish_pose)

    def publish_pose(self):
        self.position += self.speed * .1
        odom = Odometry()
        odom.header.stamp = self.get_clock().now().to_msg()
        odom.header.frame_id = 'odom'
        odom.child_frame_id = 'base_link'
        odom.pose.pose.position.x = self.position
        odom.pose.pose.orientation.w = 1.0
        odom.twist.twist.linear.x = self.speed
        self.odom.publish(odom)

        transform = TransformStamped()
        transform.header = odom.header
        transform.child_frame_id = odom.child_frame_id
        transform.transform.translation.x = self.position
        transform.transform.rotation = odom.pose.pose.orientation
        self.broadcaster.sendTransform(transform)

    def cmd(self,msg): self.speed=msg.linear.x
    def status(self):
        m=String(); m.data=f'robot speed: {self.speed:.2f} m/s'; self.pub.publish(m)
class Camera(Node):
    def __init__(self):
        super().__init__('camera_driver'); self.pub=self.create_publisher(Image,'/camera/image_raw',10); self.create_timer(.2,self.tick); self.i=0
        self.info = self.create_publisher(CameraInfo, '/camera/camera_info', 10)
    def tick(self):
        self.i+=1; m=Image(); m.header.stamp=self.get_clock().now().to_msg(); m.header.frame_id='camera_link'; m.height=120; m.width=160; m.encoding='rgb8'; m.step=480
        m.data=bytes(c for y in range(120) for x in range(160) for c in ((x+self.i)%256,y*2,100)); self.pub.publish(m)
        info = CameraInfo()
        info.header = m.header
        info.width, info.height = m.width, m.height
        info.distortion_model = 'plumb_bob'
        info.d = [0.0] * 5
        info.k = [100.0,0.0,80.0,0.0,100.0,60.0,0.0,0.0,1.0]
        self.info.publish(info)


class ImageProcessing(Node):
    def __init__(self):
        super().__init__('image_processing')
        self.create_subscription(Image, '/camera/image_raw', self.on_image, 10)
        self.create_subscription(CameraInfo, '/camera/camera_info', self.on_calibration, 10)
        self.objects = self.create_publisher(Float32, '/perception/objects', 10)

    def on_calibration(self, message):
        self.calibration = message

    def on_image(self, message):
        if message.data:
            self.objects.publish(Float32(data=float(message.data[0]) / 255.0))


class Control(Node):
    def __init__(self):
        super().__init__('control')
        self.commands = self.create_publisher(Twist, '/drive/command', 10)
        self.create_subscription(Twist, '/cmd_vel', self.commands.publish, 10)
        self.reset_client = self.create_client(Trigger, '/demo/reset')
        self.planner = ActionClient(self, SimulateSteps, '/demo/plan')


def main():
    rclpy.init(); nodes=[Sensor(),Navigation(),Robot(),Camera(),ImageProcessing(),Control()]; executor=MultiThreadedExecutor()
    for n in nodes: executor.add_node(n)
    try: executor.spin()
    except KeyboardInterrupt: pass
    finally:
        executor.shutdown()
        for n in nodes: n.destroy_node()
        rclpy.try_shutdown()

if __name__ == "__main__":
    main()

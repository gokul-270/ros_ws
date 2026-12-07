# ROS Graph 3D

ROS Graph 3D is a standalone browser dashboard for debugging ROS 2 Jazzy. It discovers the nodes and interfaces in your ROS domain and draws their connections as a 3D graph. Select a wire to see who publishes and subscribes, what the messages contain, and how quickly they arrive.

## Quick start

You need ROS 2 Jazzy, its Python client libraries, and a browser with WebGL support. The dashboard serves its own HTML and JavaScript and bundles Three.js. It runs directly with Python without an npm install or a ROS package build.

```bash
git clone --branch ros_debug_tool https://github.com/gokul-270/ros_ws.git
cd ros_ws/ros-graph-dashboard
source /opt/ros/jazzy/setup.bash
python3 server.py
```

Open [http://127.0.0.1:8765](http://127.0.0.1:8765). To inspect your own nodes, start them with the same `ROS_DOMAIN_ID` as the dashboard. Source your workspace overlay before starting the server if those nodes use custom message, service, or action types.

## Try the sample graph

In a second terminal, from the repository root, run:

```bash
source /opt/ros/jazzy/setup.bash
python3 ros-graph-dashboard/demo.py
```

The demo creates six synthetic nodes and requires the Jazzy packages `simulation_interfaces`, `sensor_msgs`, `nav_msgs`, and `tf2_ros`. It does not require robot hardware.

| To inspect | Where to look |
| --- | --- |
| Camera messages | Select `/camera/image_raw` or its wire between the camera driver and image processing nodes. |
| Motion and localization | Follow `/lidar/scan`, `/cmd_vel`, `/drive/command`, and `/odom`. |
| A service call | In Services, call `/demo/reset` with `{}`. |
| An action goal | In Actions, send `{"steps": 3}` to `/demo/plan` and inspect its result. |
| Parameters and transforms | Open Parameters to read the lidar node’s `scan_range`, or open TF to inspect the `odom` to `base_link` transform. |

## How the dashboard works

- **Graph.** Drag to orbit, switch to Pan to reposition the view, and scroll to zoom. Use the fit button or minimap to reframe the graph. The 3D Graph menu can show service and action wires when both endpoints are discovered.
- **Inspector.** Select a node or topic in the explorer or on the graph. Topic details include message type, publisher and subscriber names, endpoint QoS, and a text-only sample message.
- **Live statistics.** Compare receive rate, estimated bandwidth, and average serialized message size in the Inspector or Stats tab. The charts show up to about a minute of recent measurements for the selected topic.
- **ROS tools.** Browse or edit parameters, inspect TF frame relationships, and send service requests or action goals as JSON. Diagnostics lists topics with no discovered publisher.

The bandwidth estimate covers serialized messages received by the dashboard. The dashboard subscribes to one selected topic at a time, so it can appear in the subscriber list. By default the server listens only on localhost, and it has no authentication. Parameter edits, service requests, and action goals affect the connected ROS nodes.

## Repository layout

| Path | Contents |
| --- | --- |
| [`ros-graph-dashboard/`](ros-graph-dashboard/) | Standalone Python server, browser UI, and directly runnable demo |
| [`src/ros_graph_demo/`](src/ros_graph_demo/) | Optional ROS package for launching the demo with `ros2 run` |

See the [dashboard README](ros-graph-dashboard/README.md) for more about its controls and behavior.

# ROS Graph 3D — standalone dashboard

Run directly with Python; the dashboard needs no ROS package, colcon build, npm server, or internet connection. Three.js is bundled locally. Source ROS 2 Jazzy so Python can import its ROS libraries.

```bash
source /opt/ros/jazzy/setup.bash
python3 server.py
```

Open http://127.0.0.1:8765. Run `python3 demo.py` in another sourced terminal for synthetic topics, an RGB camera image, TF, a service, an action and editable parameters. The demo requires `simulation_interfaces`, `sensor_msgs`, `nav_msgs`, and `tf2_ros` as well as the basic Jazzy libraries.

## Features

- Real WebGL 3D graph with geometric camera, lidar, robot, navigation and generic node models; orbit by dragging, zoom by scrolling.
- Curved selectable topic wires with animated direction markers; node and topic inspectors and search.
- Live received message rate, estimated serialized bandwidth, average message size, latest payload, endpoint QoS, and up to 60 samples of rate/bandwidth history.
- Text-only sample messages and three live statistics sparklines for rate, bandwidth, and average message size.
- Service calls using JSON request fields; action goal submission, result polling and cancellation.
- Parameter discovery, reading and editing using JSON values.
- TF parent/child frame details and translations/rotations, and diagnostics for topics without discovered publishers.

## Using controls

Select a service or action in the explorer. Enter request/goal fields as JSON and press Call service or Send goal. For the demo, use `{}` with `/demo/reset` or `{"steps": 3}` with `/demo/plan`. Parameter edits and requests act on live ROS nodes. Open Parameters or TF in the explorer, or use the Diagnostics tab.

Use the same ROS_DOMAIN_ID as your robot. The server binds to localhost by default; it has no authentication. `--port 8766` changes the port. Unknown custom interface types need their workspace sourced. Message arrays are truncated for display. Bandwidth measures serialized samples received by this viewer, not network traffic. Rate/history require selecting a topic. The viewer subscribes to one selected topic at a time and appears in subscriber counts. The frame view shows the latest received transforms, without interpolation or expiry. ROS graph discovery is periodic.

## Verification

Live integration checks passed for node discovery, topic rate/bandwidth, parameter reads/writes, service calls, action goal/result, TF endpoint and all static module responses. Python and JavaScript syntax checks passed. Browser checks covered live chart rendering, wire selection, inspector tabs, and graph layer toggles. Action cancellation did not have an end-to-end check. The models are procedural approximations of the approved concept, not identical artwork. Advanced tools such as rosbag playback, lifecycle management and DDS tracing are outside this version.

The graph toolbar switches between orbit and pan, zooms and fits the scene. The upper-right orientation button toggles top view, and the lower-right minimap fits the graph. The Inspector, Messages and Stats tabs show the selected topic. On narrow windows use the Inspector button to open or dismiss the drawer. For the camera example, click the wire from `/camera_driver` to `/image_processing`. Service and action wires appear when DDS discovers both a client and a server.

Use the 3D Graph menu to show service and action wires. The default demo view opens on the six main nodes and includes live camera info and odometry links.

In the ROS workspace, the optional sample package can also be built with `colcon build --packages-select ros_graph_demo`. Source the resulting setup file and run `ros2 run ros_graph_demo demo`.

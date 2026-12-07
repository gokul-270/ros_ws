from setuptools import setup
from glob import glob
setup(name='ros_graph_demo', version='0.1.0', packages=['ros_graph_demo'], data_files=[('share/ament_index/resource_index/packages', ['resource/ros_graph_demo']), ('share/ros_graph_demo', ['package.xml'])], package_data={'ros_graph_demo': ['static/*']}, install_requires=['setuptools'], zip_safe=False, maintainer='Maintainer', maintainer_email='maintainer@example.com', description='Sample ROS graph', license='Apache-2.0', entry_points={'console_scripts': ['demo = ros_graph_demo.demo:main']})

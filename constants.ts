export const JOINT_LIMITS = {
  j1: { min: -170, max: 170 },
  j2: { min: -90, max: 90 },
  j3: { min: -90, max: 90 },
  j4: { min: -180, max: 180 },
  j5: { min: -120, max: 120 },
  j6: { min: -360, max: 360 },
};

// Robot Geometry Dimensions (Simulated units)
// Increased link lengths to ensure the robot can reach the table center (x=2.5, y=2.5)
export const ROBOT_DIMS = {
  baseHeight: 1.0,
  link1Height: 1.8, // Increased from 1.5
  link2Height: 1.8, // Increased from 1.5
  wristLength: 0.6, // Distance from J5 axis to tooltip
};

export const COLORS = {
  robotBase: '#2c3e50',
  robotJoint: '#d35400',
  robotLink: '#ecf0f1',
  table: '#7f8c8d',
  floor: '#1a1a1a',
  grid: '#34495e',
};
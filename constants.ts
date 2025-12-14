export const JOINT_LIMITS = {
  j1: { min: -170, max: 170 },
  j2: { min: -90, max: 90 },
  j3: { min: -90, max: 90 },
  j4: { min: -18, max: 18 },
  j5: { min: -110, max: 110 },
  j6: { min: -18, max: 18 },
};

// Robot Geometry Dimensions (Simulated units)
export const ROBOT_DIMS = {
  baseHeight: 1.0,
  link1Height: 1.5, // Upper arm length
  link2Height: 1.5, // Forearm length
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
export interface JointAngles {
  j1: number; // Base Rotation (Y-axis)
  j2: number; // Shoulder (X-axis)
  j3: number; // Elbow (X-axis)
  j4: number; // Wrist 1 (Z-axis / Roll)
  j5: number; // Wrist 2 (X-axis / Pitch)
  j6: number; // Flange (Z-axis / Roll)
}

export interface RobotState {
  joints: JointAngles;
  gripperOpen: boolean;
}

export interface RecordedFrame {
  timestamp: number;
  state: RobotState;
}

export interface MotionSequence {
  name: string;
  frames: RecordedFrame[];
  duration: number;
}

// Fixed positions for the "Table" and "Bin" to ensure tasks work reliably
export const WORLD_CONFIG = {
  tablePosition: [2.5, 2, 0] as [number, number, number],
  dropZonePosition: [-2.5, 1, 0] as [number, number, number],
};

export const INITIAL_JOINTS: JointAngles = {
  j1: 0,
  j2: 0,
  j3: 0,
  j4: 0,
  j5: 0,
  j6: 0,
};

export const HOME_JOINTS: JointAngles = {
  j1: 0,
  j2: -20,
  j3: 100,
  j4: 0,
  j5: 70,
  j6: 0,
};

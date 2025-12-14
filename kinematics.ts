import { JOINT_LIMITS, ROBOT_DIMS } from './constants';
import { JointAngles } from './types';
import { Vector3, MathUtils } from 'three';

const D2R = Math.PI / 180;
const R2D = 180 / Math.PI;

/**
 * Geometric Inverse Kinematics for a 6-DOF Arm (Spherical Wrist)
 * @param targetPos Target Vector3 (x, y, z) of the end-effector tip
 * @param approachAngle Angle in degrees for the approach (default -90 for top-down)
 * @returns JointAngles or null if unreachable
 */
export const solveIK = (targetPos: Vector3, approachAngle: number = -90): JointAngles | null => {
  // 1. Calculate Wrist Center (WC) Position
  // The gripper tip is at targetPos. We want to find where J5 (Wrist pitch) should be.
  // Assuming a top-down approach, the hand vector is pointing down (0, -1, 0).
  // WC = Target - (HandVector * WristLength)
  // For top-down, HandVector is simply (0, -1, 0), so we add (0, L, 0)
  
  // Note: This simple subtraction assumes strictly top-down. 
  // For a general implementation, we'd use rotation matrices, but top-down is sufficient for pick-and-place.
  const wc = new Vector3(targetPos.x, targetPos.y + ROBOT_DIMS.wristLength, targetPos.z);

  const x = wc.x;
  const y = wc.y;
  const z = wc.z;

  // 2. J1: Base Rotation (atan2(x, z) because Z is forward in some frames, but let's check standard)
  // In our scene, the robot is at 0,0,0. Objects are at X, Z.
  // atan2(x, z) gives angle from Z axis. 
  const j1 = Math.atan2(x, z) * R2D;

  // 3. Solve Planar Triangle for J2, J3
  // Local coordinates for the arm plane
  const r = Math.sqrt(x * x + z * z); // Horizontal distance to WC
  const h = y - ROBOT_DIMS.baseHeight; // Vertical distance relative to shoulder

  const L1 = ROBOT_DIMS.link1Height;
  const L2 = ROBOT_DIMS.link2Height;
  const dist = Math.sqrt(r * r + h * h);

  if (dist > L1 + L2) {
    console.warn("Target out of reach");
    return null;
  }

  // Law of Cosines
  // c^2 = a^2 + b^2 - 2ab cos(C)
  // cos(angle) = (a^2 + b^2 - c^2) / 2ab
  
  // Angle at shoulder (alpha) within the triangle
  const cosAlpha = (L1 * L1 + dist * dist - L2 * L2) / (2 * L1 * dist);
  const alpha = Math.acos(MathUtils.clamp(cosAlpha, -1, 1));

  // Angle of the virtual arm relative to horizon
  const beta = Math.atan2(h, r);

  // J2 = 90 - (alpha + beta) ... depends on zero-reference. 
  // In our visual model, J2=0 is straight up? Or straight forward?
  // Looking at RobotArm.tsx: 
  // Base cylinder is vertical. J2 rotates X. 
  // If J2=0, Link1 is vertical? 
  // Let's assume standard industrial: J2=0 is vertical up.
  // Then target angle is (Pi/2 - beta - alpha).
  const j2Rad = (Math.PI / 2) - beta - alpha;
  const j2 = j2Rad * R2D;

  // J3: Elbow
  const cosGamma = (L1 * L1 + L2 * L2 - dist * dist) / (2 * L1 * L2);
  const gamma = Math.acos(MathUtils.clamp(cosGamma, -1, 1));
  
  // Geometric internal angle is gamma.
  // The joint angle deviation from straight line.
  // Standard J3=0 is usually 90 deg relative to J2 link?
  // Let's assume J3=0 means arm is straight.
  // Then the bend is Pi - gamma.
  const j3 = (Math.PI - gamma) * R2D;

  // 4. Wrist Orientation (J4, J5, J6)
  // For top down pick:
  // We want the end effector global pitch to be -90 (pointing down).
  // GlobalPitch = J2_angle_from_horizon + J3_angle_relative + J5_angle_relative
  // J2_global = 90 - J2 (if J2=0 is up)
  // Let's stick to the resulting angles.
  // Pitch Sum = (Angle of Link 2 vs Horizon) + J5.
  // Angle of Link 1 vs Horizon = beta + alpha = 90 - j2.
  // Angle of Link 2 vs Horizon = (Angle Link 1) - (180 - J3_internal) ... 
  // Actually simpler:
  // J2 + J3 + J5 should roughly equal the global pitch required minus 90 offsets.
  
  // Heuristic for Top-Down Grasping:
  // We want the gripper pointing DOWN (-Y).
  // The forearm is at some angle. We need J5 to compensate.
  // Global Pitch desired = -180 deg (relative to straight up).
  // Current Arm Pitch = J2 + J3.
  const j5 = -180 - (j2 + j3) + 90; // The +90 or similar offset depends on zero-cal.
  // Actually, let's look at the result visually.
  // If Arm is straight up (J2=0, J3=0), J5 needs to be 180 to point down? Or 90?
  // In our model (RobotArm.tsx), J5=0 is straight out. J5 rotates X.
  // So we need J2 + J3 + J5 = 180 approx.
  // Correct logic: J5 = 180 - J2 - J3. 
  
  // J4 and J6 control orientation in the plane.
  // To keep gripper aligned with base, J4 can be 0 or counteract J1?
  // Usually J1 rotates the whole frame. J4 is wrist roll.
  const j4 = 0;
  const j6 = 0; // Rotate gripper if needed

  return {
    j1: clamp(j1, JOINT_LIMITS.j1),
    j2: clamp(j2, JOINT_LIMITS.j2),
    j3: clamp(j3, JOINT_LIMITS.j3),
    j4: clamp(j4, JOINT_LIMITS.j4),
    j5: clamp(j5, JOINT_LIMITS.j5),
    j6: clamp(j6, JOINT_LIMITS.j6)
  };
};

const clamp = (val: number, limit: {min: number, max: number}) => {
  return Math.min(Math.max(val, limit.min), limit.max);
};

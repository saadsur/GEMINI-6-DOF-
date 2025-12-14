import React, { useRef, useState, useEffect } from 'react';
import { useFrame } from '@react-three/fiber';
import { useBox, useLockConstraint } from '@react-three/cannon';
import { Group, Vector3, Mesh, Object3D } from 'three';
import { RobotState } from '../types';
import { COLORS, ROBOT_DIMS } from '../constants';

interface RobotArmProps {
  targetState: RobotState;
  setActualState: (state: RobotState) => void;
  sceneObjects: Record<string, React.MutableRefObject<Object3D | undefined>>;
}

const LERP_SPEED = 0.1;

export const RobotArm: React.FC<RobotArmProps> = ({ targetState, setActualState, sceneObjects }) => {
  const j1Ref = useRef<Group>(null);
  const j2Ref = useRef<Group>(null);
  const j3Ref = useRef<Group>(null);
  const j4Ref = useRef<Group>(null);
  const j5Ref = useRef<Group>(null);
  const j6Ref = useRef<Group>(null);
  
  const gripperLeftRef = useRef<Mesh>(null);
  const gripperRightRef = useRef<Mesh>(null);
  
  // Physics body for the gripper "Palm"
  const [palmBody, palmApi] = useBox(() => ({
    type: 'Kinematic',
    args: [0.2, 0.2, 0.2], 
    position: [0, 5, 0]
  }));

  const lerpAngle = (current: number, target: number, speed: number) => {
    return current + (target - current) * speed;
  };

  useFrame(() => {
    if (!j1Ref.current || !j2Ref.current || !j3Ref.current || !j4Ref.current || !j5Ref.current || !j6Ref.current) return;

    // 1. Interpolate Joints
    const degToRad = Math.PI / 180;
    
    j1Ref.current.rotation.y = lerpAngle(j1Ref.current.rotation.y, targetState.joints.j1 * degToRad, LERP_SPEED);
    j2Ref.current.rotation.x = lerpAngle(j2Ref.current.rotation.x, targetState.joints.j2 * degToRad, LERP_SPEED);
    j3Ref.current.rotation.x = lerpAngle(j3Ref.current.rotation.x, targetState.joints.j3 * degToRad, LERP_SPEED);
    j4Ref.current.rotation.z = lerpAngle(j4Ref.current.rotation.z, targetState.joints.j4 * degToRad, LERP_SPEED);
    j5Ref.current.rotation.x = lerpAngle(j5Ref.current.rotation.x, targetState.joints.j5 * degToRad, LERP_SPEED);
    j6Ref.current.rotation.z = lerpAngle(j6Ref.current.rotation.z, targetState.joints.j6 * degToRad, LERP_SPEED);

    // 2. Gripper Animation
    // Increase the open gap to accommodate objects
    const targetGap = targetState.gripperOpen ? 0.2 : 0.05; 
    if (gripperLeftRef.current && gripperRightRef.current) {
        gripperLeftRef.current.position.x = lerpAngle(gripperLeftRef.current.position.x, -targetGap, LERP_SPEED * 2);
        gripperRightRef.current.position.x = lerpAngle(gripperRightRef.current.position.x, targetGap, LERP_SPEED * 2);
    }

    // 3. Sync Physics Body
    const flange = j6Ref.current;
    const worldPos = new Vector3();
    const worldQuat = flange.getWorldQuaternion(flange.quaternion.clone());
    flange.getWorldPosition(worldPos);

    // Offset to match the physical center of the fingers
    // Hierarchy: J6 -> Gripper structure -> Fingers
    // Adjust this offset based on visual placement of the gripper fingers
    const offset = new Vector3(0, 0.45, 0).applyQuaternion(worldQuat);
    worldPos.add(offset);

    palmApi.position.set(worldPos.x, worldPos.y, worldPos.z);
    palmApi.quaternion.set(worldQuat.x, worldQuat.y, worldQuat.z, worldQuat.w);
  });

  return (
    <group position={[0, 0, 0]}>
      {/* Base */}
      <mesh position={[0, ROBOT_DIMS.baseHeight / 2, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.7, 0.9, ROBOT_DIMS.baseHeight, 32]} />
        <meshStandardMaterial color={COLORS.robotBase} />
      </mesh>

      {/* Joint 1 (Waist) - Rotates Y */}
      <group position={[0, ROBOT_DIMS.baseHeight, 0]} ref={j1Ref}>
        <mesh position={[0, 0.2, 0]} castShadow>
          <cylinderGeometry args={[0.6, 0.6, 0.4]} />
          <meshStandardMaterial color={COLORS.robotJoint} />
        </mesh>
        
        {/* Link 1 (Shoulder mount) */}
        <group position={[0, 0.4, 0]}> 
            <mesh position={[0, 0.5, 0]}>
                 <boxGeometry args={[0.8, 1, 0.8]} />
                 <meshStandardMaterial color={COLORS.robotLink} />
            </mesh>

            {/* Joint 2 (Shoulder) - Rotates X */}
            <group position={[0, 0.8, 0]} ref={j2Ref}>
                 <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
                     <cylinderGeometry args={[0.5, 0.5, 1.2]} />
                     <meshStandardMaterial color={COLORS.robotJoint} />
                 </mesh>

                 {/* Link 2 (Upper Arm) */}
                 <group position={[0, ROBOT_DIMS.link1Height/2, 0]}>
                    <mesh position={[0, 0, 0]} castShadow>
                        <boxGeometry args={[0.5, ROBOT_DIMS.link1Height, 0.5]} />
                        <meshStandardMaterial color={COLORS.robotLink} />
                    </mesh>

                    {/* Joint 3 (Elbow) - Rotates X */}
                    <group position={[0, ROBOT_DIMS.link1Height/2, 0]} ref={j3Ref}>
                        <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
                            <cylinderGeometry args={[0.4, 0.4, 1.1]} />
                            <meshStandardMaterial color={COLORS.robotJoint} />
                        </mesh>
                        
                        {/* Link 3 (Forearm) */}
                        <group position={[0, ROBOT_DIMS.link2Height/2, 0]}>
                             <mesh position={[0, 0, 0]} castShadow>
                                <cylinderGeometry args={[0.35, 0.45, ROBOT_DIMS.link2Height]} />
                                <meshStandardMaterial color={COLORS.robotLink} />
                             </mesh>

                             {/* Joint 4 (Wrist 1) - Rotates Z (Roll) */}
                             {/* Shifted up to clear forearm */}
                             <group position={[0, ROBOT_DIMS.link2Height/2 + 0.1, 0]} ref={j4Ref}>
                                <mesh position={[0, 0.1, 0]}>
                                    <cylinderGeometry args={[0.4, 0.4, 0.3]} />
                                    <meshStandardMaterial color={COLORS.robotJoint} />
                                </mesh>

                                {/* Wrist 2 Housing */}
                                <group position={[0, 0.4, 0]}>
                                    
                                    {/* Joint 5 (Wrist 2) - Rotates X (Pitch) */}
                                    <group ref={j5Ref}>
                                        <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
                                            <cylinderGeometry args={[0.3, 0.3, 0.8]} />
                                            <meshStandardMaterial color={COLORS.robotJoint} />
                                        </mesh>

                                        {/* Wrist Flange Holder */}
                                        {/* Shifted up to clear wrist pitch */}
                                        <group position={[0, 0.35, 0]}>
                                            <mesh>
                                                <boxGeometry args={[0.4, 0.5, 0.4]} />
                                                <meshStandardMaterial color={COLORS.robotLink} />
                                            </mesh>

                                            {/* Joint 6 (Flange) - Rotates Z (Roll) */}
                                            {/* This is the axis the gripper rotates around. */}
                                            <group position={[0, 0.35, 0]} ref={j6Ref}>
                                                <mesh>
                                                    <cylinderGeometry args={[0.35, 0.35, 0.1]} />
                                                    <meshStandardMaterial color="#333" />
                                                </mesh>

                                                {/* GRIPPER ASSEMBLY - Children of J6 rotate with it */}
                                                <group position={[0, 0.1, 0]}>
                                                    <mesh position={[0, 0.05, 0]}>
                                                        <boxGeometry args={[0.8, 0.1, 0.3]} />
                                                        <meshStandardMaterial color="#666" />
                                                    </mesh>
                                                    <mesh ref={gripperLeftRef} position={[-0.2, 0.3, 0]}>
                                                        <boxGeometry args={[0.1, 0.4, 0.2]} />
                                                        <meshStandardMaterial color="#222" />
                                                    </mesh>
                                                    <mesh ref={gripperRightRef} position={[0.2, 0.3, 0]}>
                                                        <boxGeometry args={[0.1, 0.4, 0.2]} />
                                                        <meshStandardMaterial color="#222" />
                                                    </mesh>
                                                    
                                                    {/* Debug Visual for Sensor */}
                                                    <mesh ref={palmBody as any} visible={false}>
                                                        <boxGeometry args={[0.2, 0.2, 0.2]} />
                                                        <meshBasicMaterial color="red" wireframe />
                                                    </mesh>

                                                    <GripperLogic 
                                                        palmBody={palmBody} 
                                                        isOpen={targetState.gripperOpen} 
                                                        sceneObjects={sceneObjects}
                                                    />
                                                </group>
                                            </group>
                                        </group>
                                    </group>
                                </group>
                             </group>
                        </group>
                    </group>
                 </group>
            </group>
        </group>
      </group>
    </group>
  );
};

const GripperLogic = ({ 
    palmBody, 
    isOpen, 
    sceneObjects 
}: { 
    palmBody: React.MutableRefObject<Object3D>, 
    isOpen: boolean,
    sceneObjects: Record<string, React.MutableRefObject<Object3D | undefined>>
}) => {
    const [attachedRef, setAttachedRef] = useState<React.MutableRefObject<Object3D | undefined> | null>(null);

    useEffect(() => {
        if (isOpen) {
            setAttachedRef(null);
        } else if (!attachedRef) {
            let closestDist = Infinity;
            let closestObj: React.MutableRefObject<Object3D | undefined> | null = null;
            
            const palmPos = new Vector3();
            if (palmBody.current) palmBody.current.getWorldPosition(palmPos);

            Object.entries(sceneObjects).forEach(([name, objRef]) => {
                if (objRef.current) {
                    const objPos = new Vector3();
                    objRef.current.getWorldPosition(objPos);
                    const dist = palmPos.distanceTo(objPos);
                    
                    if (dist < closestDist) {
                        closestDist = dist;
                        closestObj = objRef;
                    }
                }
            });

            // Grip threshold increased slightly
            if (closestObj && closestDist < 1.0) {
                setAttachedRef(closestObj);
            }
        }
    }, [isOpen, sceneObjects, palmBody]);

    return attachedRef ? (
        <GripperConstraint bodyA={palmBody} bodyB={attachedRef as React.MutableRefObject<Object3D>} />
    ) : null;
};

const GripperConstraint = ({ 
    bodyA, 
    bodyB 
}: { 
    bodyA: React.MutableRefObject<Object3D>, 
    bodyB: React.MutableRefObject<Object3D> 
}) => {
    useLockConstraint(bodyA, bodyB, { maxForce: 10000 });
    return null;
};
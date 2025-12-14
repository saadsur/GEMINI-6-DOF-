import React, { useState, useEffect, useRef } from 'react';
import { Canvas } from '@react-three/fiber';
import { Physics } from '@react-three/cannon';
import { OrbitControls, Environment, Grid, Stars } from '@react-three/drei';
import { Object3D, Vector3, MathUtils } from 'three';
import { RobotArm } from './components/RobotArm';
import { Floor, Workbench, DropZone, InteractableBox } from './components/PhysicsObjects';
import { ControlPanel } from './components/ControlPanel';
import { RobotState, JointAngles, HOME_JOINTS, RecordedFrame } from './types';
import { JOINT_LIMITS, ROBOT_DIMS } from './constants';
import { solveIK } from './kinematics';

const App: React.FC = () => {
  // --- STATE ---
  const [robotState, setRobotState] = useState<RobotState>({
    joints: HOME_JOINTS,
    gripperOpen: true,
  });

  const [dynamicObjects, setDynamicObjects] = useState<Array<{id: string, pos: [number, number, number], color: string}>>([
      { id: 'box1', pos: [2.5, 2.5, 0], color: '#e74c3c' }
  ]);
  
  // Track the ID of the object we want to pick
  const [targetObjectId, setTargetObjectId] = useState<string | null>('box1');

  const handleUpdateRobotState = (newState: RobotState) => {
    // Clamp manually updated joints
    const clamped: any = {};
    (Object.keys(newState.joints) as Array<keyof JointAngles>).forEach(k => {
        const key = k as keyof JointAngles;
        clamped[key] = MathUtils.clamp(newState.joints[key], JOINT_LIMITS[key].min, JOINT_LIMITS[key].max);
    });
    setRobotState({ ...newState, joints: clamped });
  };

  // Scene Object Registry
  const [sceneObjects, setSceneObjects] = useState<Record<string, React.MutableRefObject<Object3D | undefined>>>({});
  const registerObject = (name: string, ref: React.MutableRefObject<Object3D | undefined>) => {
    setSceneObjects(prev => ({ ...prev, [name]: ref }));
  };

  const [isProcessing, setIsProcessing] = useState(false);
  
  // Recording
  const [isRecording, setIsRecording] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [recordedFrames, setRecordedFrames] = useState<RecordedFrame[]>([]);
  const recordStartTime = useRef<number>(0);
  const currentStateRef = useRef(robotState);
  
  useEffect(() => { currentStateRef.current = robotState; }, [robotState]);

  useEffect(() => {
    let interval: any;
    if (isRecording) {
      recordStartTime.current = Date.now();
      setRecordedFrames([]); 
      interval = setInterval(() => {
        const time = Date.now() - recordStartTime.current;
        setRecordedFrames(prev => [...prev, { timestamp: time, state: currentStateRef.current }]);
      }, 50); 
    }
    return () => clearInterval(interval);
  }, [isRecording]);

  const playRecording = async () => {
    if (recordedFrames.length === 0) return;
    setIsPlaying(true);
    const start = Date.now();
    const duration = recordedFrames[recordedFrames.length - 1].timestamp;
    
    const animate = () => {
      const now = Date.now() - start;
      if (now > duration) {
        setIsPlaying(false);
        handleUpdateRobotState(recordedFrames[recordedFrames.length - 1].state);
        return;
      }
      const frame = recordedFrames.find(f => f.timestamp >= now);
      if (frame) handleUpdateRobotState(frame.state);
      requestAnimationFrame(animate);
    };
    requestAnimationFrame(animate);
  };

  // --- SPAWN LOGIC ---
  const spawnRandomObject = () => {
      const id = `box_${Date.now()}`;
      // Random pos on table: X=[1.5, 3.5], Z=[-1, 1], Y=2.5
      const x = 1.5 + Math.random() * 1.5;
      const z = -1.0 + Math.random() * 2.0;
      const color = '#' + Math.floor(Math.random()*16777215).toString(16);
      
      setDynamicObjects([{ id, pos: [x, 2.5, z], color }]);
      setTargetObjectId(id);
  };

  // --- DYNAMIC TASK ENGINE (IK) ---
  const runTask = async (taskName: string) => {
    if (isProcessing) return;
    setIsProcessing(true);

    try {
        let sequence: Array<{joints: JointAngles, gripperOpen: boolean, duration: number}> = [];

        if (taskName === 'HOME') {
            sequence = [{ joints: HOME_JOINTS, gripperOpen: true, duration: 2000 }];
        } 
        else if (taskName === 'PICK_RANDOM' || taskName === 'PICK_BOX' || taskName === 'PICK_CYL') {
            if (!targetObjectId || !sceneObjects[targetObjectId]?.current) {
                console.warn("Target object not found");
                setIsProcessing(false);
                return;
            }

            const targetObj = sceneObjects[targetObjectId].current;
            const targetPos = new Vector3();
            targetObj.getWorldPosition(targetPos);

            console.log("IK Target:", targetPos);

            // 1. Hover Position (2 units above object)
            const hoverPos = targetPos.clone().add(new Vector3(0, 2.0, 0));
            const hoverJoints = solveIK(hoverPos);
            
            // 2. Grasp Position (Slightly above center to grab top)
            const graspPos = targetPos.clone().add(new Vector3(0, 0.2, 0)); 
            const graspJoints = solveIK(graspPos);

            if (!hoverJoints || !graspJoints) {
                alert("Target Unreachable!");
                setIsProcessing(false);
                return;
            }

            // Build Sequence
            sequence = [
                // Move to Hover
                { joints: hoverJoints, gripperOpen: true, duration: 1500 },
                // Lower to Grasp
                { joints: graspJoints, gripperOpen: true, duration: 1000 },
                // Close Gripper
                { joints: graspJoints, gripperOpen: false, duration: 500 },
                // Lift Back to Hover
                { joints: hoverJoints, gripperOpen: false, duration: 1000 },
            ];
        }
        else if (taskName === 'PLACE') {
            // Hardcoded Place Zone for now [-2.5, 1, 0]
            // We want to place at [-2.5, 1.5, 0]
            const placePos = new Vector3(-2.5, 1.5, 0);
            const hoverPlacePos = new Vector3(-2.5, 3.0, 0);

            const placeJoints = solveIK(placePos);
            const hoverPlaceJoints = solveIK(hoverPlacePos);

            if (!placeJoints || !hoverPlaceJoints) {
                 alert("Place Zone Unreachable!");
                 setIsProcessing(false);
                 return;
            }

            sequence = [
                // Move to Hover Place
                { joints: hoverPlaceJoints, gripperOpen: false, duration: 2000 },
                // Lower
                { joints: placeJoints, gripperOpen: false, duration: 1000 },
                // Release
                { joints: placeJoints, gripperOpen: true, duration: 500 },
                // Lift
                { joints: hoverPlaceJoints, gripperOpen: true, duration: 1000 },
                // Home
                { joints: HOME_JOINTS, gripperOpen: true, duration: 1500 }
            ];
        }

        // Execute Sequence
        for (const step of sequence) {
            await animateToState(step.joints, step.gripperOpen, step.duration);
        }

    } catch (e) {
        console.error("Task Error", e);
    }
    
    setIsProcessing(false);
  };

  const animateToState = (targetJoints: JointAngles, targetGripper: boolean, duration: number) => {
    return new Promise<void>(resolve => {
        const startState = currentStateRef.current;
        const startTime = Date.now();
        
        const animate = () => {
             const now = Date.now();
             const progress = Math.min((now - startTime) / duration, 1);
             // Ease In Out Cubic
             const ease = progress < 0.5 ? 4 * progress * progress * progress : 1 - Math.pow(-2 * progress + 2, 3) / 2;

             const newJoints: any = {};
             (Object.keys(targetJoints) as Array<keyof JointAngles>).forEach(key => {
                 newJoints[key] = startState.joints[key] + (targetJoints[key] - startState.joints[key]) * ease;
             });

             handleUpdateRobotState({
                 joints: newJoints,
                 gripperOpen: targetGripper
             });

             if (progress < 1) {
                 requestAnimationFrame(animate);
             } else {
                 resolve();
             }
        };
        requestAnimationFrame(animate);
    });
  };

  return (
    <div className="w-full h-full relative">
      <Canvas shadows camera={{ position: [5, 5, 5], fov: 45 }}>
        <color attach="background" args={['#111']} />
        <ambientLight intensity={0.5} />
        <spotLight position={[10, 20, 10]} angle={0.3} penumbra={1} intensity={2} castShadow shadow-mapSize={[2048, 2048]} />
        <Environment preset="city" />
        <Stars radius={100} depth={50} count={5000} factor={4} saturation={0} fade speed={1} />
        
        <Physics gravity={[0, -9.81, 0]} allowSleep={false} iterations={20} stepSize={1/60}>
            <Floor />
            <Grid position={[0, -0.49, 0]} args={[50, 50]} cellSize={1} cellThickness={1} cellColor="#444" sectionColor="#666" />
            <Workbench />
            <DropZone />
            
            <RobotArm 
              targetState={robotState} 
              setActualState={() => {}} 
              sceneObjects={sceneObjects}
            />

            {dynamicObjects.map(obj => (
                <InteractableBox 
                    key={obj.id}
                    position={obj.pos} 
                    color={obj.color} 
                    name={obj.id} 
                    onRegister={registerObject}
                />
            ))}

        </Physics>
        <OrbitControls makeDefault minPolarAngle={0} maxPolarAngle={Math.PI / 2.1} />
      </Canvas>

      <ControlPanel 
        robotState={robotState} 
        onUpdate={handleUpdateRobotState}
        onRunTask={runTask}
        onSpawnRandom={spawnRandomObject}
        isProcessing={isProcessing}
        isRecording={isRecording}
        toggleRecording={() => setIsRecording(!isRecording)}
        recordedFrames={recordedFrames.length}
        playRecording={playRecording}
        isPlaying={isPlaying}
      />
    </div>
  );
};

export default App;
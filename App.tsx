import React, { useState, useEffect, useRef } from 'react';
import { Canvas } from '@react-three/fiber';
import { Physics } from '@react-three/cannon';
import { OrbitControls, Environment, Grid, Stars } from '@react-three/drei';
import { Object3D, Vector3, MathUtils } from 'three';
import { RobotArm } from './components/RobotArm';
import { Floor, Workbench, DropZone, InteractableBox } from './components/PhysicsObjects';
import { ControlPanel } from './components/ControlPanel';
import { RobotState, JointAngles, HOME_JOINTS, RecordedFrame } from './types';
import { JOINT_LIMITS } from './constants';
import { solveIK } from './kinematics';
import { GoogleGenAI, FunctionDeclaration, Type } from "@google/genai";

const App: React.FC = () => {
  // --- STATE ---
  const [robotState, setRobotState] = useState<RobotState>({
    joints: HOME_JOINTS,
    gripperOpen: true,
  });

  const [dynamicObjects, setDynamicObjects] = useState<Array<{id: string, pos: [number, number, number], color: string}>>([
      { id: 'box1', pos: [2.5, 2.5, 0], color: '#e74c3c' }
  ]);
  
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
      // Random pos on table: X=[1.5, 3.0], Z=[-1, 1], Y=2.5
      // With increased arm length, we can reach further, but let's keep it safe.
      const x = 1.8 + Math.random() * 1.0; 
      const z = -0.8 + Math.random() * 1.6;
      const color = '#' + Math.floor(Math.random()*16777215).toString(16);
      
      setDynamicObjects(prev => [...prev, { id, pos: [x, 2.5, z], color }]);
  };

  // --- GEMINI AI COMMANDER ---
  const handleAICommand = async (prompt: string): Promise<string> => {
    if (!process.env.API_KEY) return "API Key not found in environment.";

    try {
      const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
      
      const toolExec: FunctionDeclaration = {
          name: 'generateTrajectory',
          description: 'Calculate and execute a high-level robot trajectory based on user intent.',
          parameters: {
              type: Type.OBJECT,
              properties: {
                  actions: { 
                      type: Type.ARRAY, 
                      description: "List of actions to perform. Valid: 'PICK', 'PLACE', 'HOME', 'WAVE', 'SHAKE'",
                      items: { type: Type.STRING }
                  },
                  targetDescription: {
                      type: Type.STRING,
                      description: "For 'PICK', description of the object."
                  }
              },
              required: ['actions']
          }
      };

      const objectList = dynamicObjects.map(o => `Object ID: ${o.id}, Color: ${o.color}, Position: [${o.pos[0].toFixed(1)}, ${o.pos[2].toFixed(1)}]`).join('\n');
      const sysPrompt = `You are a robotic motion planner. The user controls a 6-DOF arm.
      Objects on table:
      ${objectList}
      
      User will ask to perform tasks. You must plan the sequence of actions.
      Example: "Pick up the red box and shake it" -> actions: ["PICK", "SHAKE"]
      Example: "Put it away" -> actions: ["PLACE", "HOME"]
      
      Available actions:
      - PICK: Go to object, descend, grip, ascend.
      - PLACE: Go to drop zone, descend, release, ascend.
      - HOME: Go to safe home position.
      - SHAKE: Perform a shaking motion.
      - WAVE: Perform a waving motion.
      
      Return the 'generateTrajectory' tool call.
      `;

      const response = await ai.models.generateContent({
          model: 'gemini-2.5-flash',
          contents: prompt,
          config: {
              systemInstruction: sysPrompt,
              tools: [{ functionDeclarations: [toolExec] }]
          }
      });

      const fc = response.functionCalls?.[0];
      if (fc && fc.name === 'generateTrajectory') {
          const { actions, targetDescription } = fc.args as any;
          
          let targetId: string | undefined = undefined;
          if (targetDescription) {
             if (targetDescription.toLowerCase().includes('random')) {
                  if (dynamicObjects.length > 0) targetId = dynamicObjects[Math.floor(Math.random() * dynamicObjects.length)].id;
             } else {
                  targetId = dynamicObjects[dynamicObjects.length - 1]?.id;
             }
          } else {
             targetId = dynamicObjects[dynamicObjects.length - 1]?.id; 
          }

          // Execute the sequence
          for (const action of actions) {
              if (action === 'PICK') await runTask('PICK_RANDOM', targetId);
              else if (action === 'PLACE') await runTask('PLACE');
              else if (action === 'HOME') await runTask('HOME');
              // Simple "Trajectory" for Shake/Wave (Hardcoded relative moves)
              else if (action === 'SHAKE') await performShake();
              else if (action === 'WAVE') await performWave();
          }
          
          return `Executed sequence: ${actions.join(' -> ')}`;
      }
      
      return response.text || "I didn't understand the command.";

    } catch (e: any) {
        console.error(e);
        return "AI Error: " + e.message;
    }
  };

  // --- TRAJECTORY UTILS ---
  const performShake = async () => {
      const current = currentStateRef.current.joints;
      // Shake J6/J5
      await animateToState({ ...current, j6: current.j6 + 30 }, false, 200);
      await animateToState({ ...current, j6: current.j6 - 30 }, false, 200);
      await animateToState({ ...current, j6: current.j6 + 30 }, false, 200);
      await animateToState(current, false, 200);
  };
  
  const performWave = async () => {
      const current = currentStateRef.current.joints;
      // Wave J4
      await animateToState({ ...current, j4: current.j4 + 30 }, true, 300);
      await animateToState({ ...current, j4: current.j4 - 30 }, true, 300);
      await animateToState(current, true, 300);
  };

  const runTask = async (taskName: string, specificTargetId?: string) => {
    if (isProcessing && taskName !== 'PICK_RANDOM') return; // Allow recursive calls if managed
    setIsProcessing(true);

    try {
        const sequence: Array<{joints: JointAngles, gripperOpen: boolean, duration: number}> = [];

        // Helper to plan cartesian path
        const planCartesianMove = (startPos: Vector3, endPos: Vector3, steps: number, gripperOpen: boolean, durationMs: number) => {
             const frames = [];
             for(let i=1; i<=steps; i++) {
                 const t = i / steps;
                 const pos = new Vector3().lerpVectors(startPos, endPos, t);
                 const sol = solveIK(pos);
                 if (sol) {
                     frames.push({ joints: sol, gripperOpen, duration: durationMs / steps });
                 } else {
                     console.warn("Unreachable point in path:", pos);
                 }
             }
             return frames;
        };

        if (taskName === 'HOME') {
            sequence.push({ joints: HOME_JOINTS, gripperOpen: true, duration: 2000 });
        } 
        else if (taskName === 'PICK_RANDOM' || taskName === 'PICK_BOX') {
            const targetId = specificTargetId || targetObjectId;
            if (!targetId || !sceneObjects[targetId]?.current) {
                console.warn("Target object not found");
                setIsProcessing(false);
                return;
            }

            const targetObj = sceneObjects[targetId].current;
            const targetPos = new Vector3();
            targetObj.getWorldPosition(targetPos);
            
            // Grasp height: Object center + half height + offset
            const GRASP_Y_OFFSET = 0.3; 

            // 2. Hover (Approach)
            const hoverPos = targetPos.clone().add(new Vector3(0, 1.5, 0));
            const hoverJoints = solveIK(hoverPos);
            
            // 3. Grasp
            const graspPos = targetPos.clone().add(new Vector3(0, GRASP_Y_OFFSET, 0)); 
            const graspJoints = solveIK(graspPos);

            if (!hoverJoints) {
                 alert("Approach position unreachable!");
                 setIsProcessing(false);
                 return;
            }
            if (!graspJoints) {
                alert("Grasp position unreachable! Try moving the object closer.");
                setIsProcessing(false);
                return;
            }

            // Add Hover
            sequence.push({ joints: hoverJoints, gripperOpen: true, duration: 1500 });
            
            // Cartesian Move Down (Linear)
            const downPath = planCartesianMove(hoverPos, graspPos, 15, true, 1200);
            sequence.push(...downPath);

            // Close Gripper
            sequence.push({ joints: graspJoints, gripperOpen: false, duration: 500 });
            
            // Cartesian Move Up (Linear)
            const upPath = planCartesianMove(graspPos, hoverPos, 15, false, 1200);
            sequence.push(...upPath);
        }
        else if (taskName === 'PLACE') {
            const placePos = new Vector3(-2.5, 1.5, 0); // Drop zone
            const hoverPlacePos = new Vector3(-2.5, 3.0, 0);

            const placeJoints = solveIK(placePos);
            const hoverPlaceJoints = solveIK(hoverPlacePos);

            if (!placeJoints || !hoverPlaceJoints) {
                 alert("Place Zone Unreachable!");
                 setIsProcessing(false);
                 return;
            }

            sequence.push({ joints: hoverPlaceJoints, gripperOpen: false, duration: 2000 });
            
            // Linear Down
            const downPath = planCartesianMove(hoverPlacePos, placePos, 15, false, 1200);
            sequence.push(...downPath);
            
            // Release
            sequence.push({ joints: placeJoints, gripperOpen: true, duration: 500 });
            
            // Linear Up
            const upPath = planCartesianMove(placePos, hoverPlacePos, 15, true, 1200);
            sequence.push(...upPath);

            // Home
            sequence.push({ joints: HOME_JOINTS, gripperOpen: true, duration: 1500 });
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
             const ease = progress; 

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
        onAICommand={handleAICommand}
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
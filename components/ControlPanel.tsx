import React, { useState } from 'react';
import { JOINT_LIMITS } from '../constants';
import { JointAngles, RobotState } from '../types';

interface ControlPanelProps {
  robotState: RobotState;
  onUpdate: (newState: RobotState) => void;
  onRunTask: (taskName: string) => void;
  onSpawnRandom: () => void; // New Prop
  onAICommand: (prompt: string) => Promise<string>;
  isProcessing: boolean;
  
  // Recording props
  isRecording: boolean;
  toggleRecording: () => void;
  recordedFrames: number;
  playRecording: () => void;
  isPlaying: boolean;
}

export const ControlPanel: React.FC<ControlPanelProps> = ({
  robotState,
  onUpdate,
  onRunTask,
  onSpawnRandom,
  onAICommand,
  isProcessing,
  isRecording,
  toggleRecording,
  recordedFrames,
  playRecording,
  isPlaying
}) => {
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiStatus, setAiStatus] = useState('');
  const [isAiProcessing, setIsAiProcessing] = useState(false);

  const handleSliderChange = (joint: keyof JointAngles, value: number) => {
    if (isProcessing || isPlaying) return;
    onUpdate({
      ...robotState,
      joints: {
        ...robotState.joints,
        [joint]: value,
      },
    });
  };

  const toggleGripper = () => {
    if (isProcessing || isPlaying) return;
    onUpdate({
      ...robotState,
      gripperOpen: !robotState.gripperOpen,
    });
  };

  const handleAISubmit = async () => {
    if (!aiPrompt.trim()) return;
    setIsAiProcessing(true);
    setAiStatus('Processing command...');
    try {
      const result = await onAICommand(aiPrompt);
      setAiStatus(result);
      setAiPrompt('');
    } catch (error) {
      setAiStatus('Error: ' + (error instanceof Error ? error.message : 'Unknown error'));
    } finally {
      setIsAiProcessing(false);
    }
  };

  return (
    <div className="absolute top-4 right-4 w-80 bg-gray-900/90 backdrop-blur-md p-4 rounded-xl text-white shadow-2xl border border-gray-700 max-h-[90vh] overflow-y-auto">
      <h2 className="text-xl font-bold mb-4 text-orange-500 flex items-center gap-2">
        <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
        </svg>
        RoboSim Control
      </h2>

      {/* AI Commander */}
      <div className="mb-6 p-3 bg-gray-800 rounded-lg border border-gray-600">
        <h3 className="text-sm uppercase tracking-wider text-purple-400 font-semibold mb-2">AI Commander</h3>
        <div className="space-y-2">
            <textarea 
                value={aiPrompt}
                onChange={(e) => setAiPrompt(e.target.value)}
                placeholder="Describe a task (e.g., 'Pick up the red box and shake it')"
                className="w-full h-16 bg-gray-900 border border-gray-700 rounded p-2 text-xs text-white resize-none focus:border-purple-500 focus:outline-none"
                disabled={isAiProcessing || isProcessing || isPlaying}
            />
            <button
                onClick={handleAISubmit}
                disabled={isAiProcessing || isProcessing || isPlaying || !aiPrompt.trim()}
                className="w-full bg-purple-600 hover:bg-purple-500 disabled:opacity-50 disabled:cursor-not-allowed p-2 rounded text-xs font-bold transition-colors text-white"
            >
                {isAiProcessing ? 'PLANNING...' : 'EXECUTE'}
            </button>
            {aiStatus && (
                <div className="text-xs text-gray-300 bg-gray-900/50 p-2 rounded border border-gray-700">
                    {aiStatus}
                </div>
            )}
        </div>
      </div>

      {/* Manual Controls */}
      <div className="space-y-4 mb-6">
        <h3 className="text-sm uppercase tracking-wider text-gray-400 font-semibold">Manual Joints</h3>
        
        {Object.entries(JOINT_LIMITS).map(([key, limit]) => (
          <div key={key} className="space-y-1">
            <div className="flex justify-between text-xs text-gray-300">
              <span className="uppercase font-mono">{key}</span>
              <span className="font-mono">{Math.round(robotState.joints[key as keyof JointAngles])}°</span>
            </div>
            <input
              type="range"
              min={limit.min}
              max={limit.max}
              value={robotState.joints[key as keyof JointAngles]}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => handleSliderChange(key as keyof JointAngles, Number(e.target.value))}
              disabled={isProcessing || isPlaying}
              className="w-full h-2 bg-gray-700 rounded-lg appearance-none cursor-pointer accent-orange-500 hover:accent-orange-400 disabled:opacity-50"
            />
          </div>
        ))}
      </div>

      {/* Gripper Control */}
      <div className="mb-6 p-3 bg-gray-800 rounded-lg border border-gray-700">
         <div className="flex justify-between items-center mb-2">
            <span className="text-sm font-semibold text-gray-300">End Effector</span>
            <span className={`text-xs font-mono px-2 py-0.5 rounded ${robotState.gripperOpen ? 'bg-green-900 text-green-300' : 'bg-red-900 text-red-300'}`}>
                {robotState.gripperOpen ? 'OPEN' : 'CLOSED'}
            </span>
         </div>
         <button
            onClick={toggleGripper}
            disabled={isProcessing || isPlaying}
            className={`w-full py-2 rounded font-bold text-sm transition-colors ${
                robotState.gripperOpen 
                ? 'bg-blue-600 hover:bg-blue-500 text-white' 
                : 'bg-red-600 hover:bg-red-500 text-white'
            } disabled:opacity-50 disabled:cursor-not-allowed`}
         >
            {robotState.gripperOpen ? 'GRIP' : 'RELEASE'}
         </button>
      </div>

      {/* Automated Tasks */}
      <div className="space-y-3 mb-6">
        <h3 className="text-sm uppercase tracking-wider text-gray-400 font-semibold">Automation</h3>
        
        <button
            onClick={onSpawnRandom}
            disabled={isProcessing || isPlaying}
            className="w-full mb-2 bg-gray-700 hover:bg-gray-600 p-2 rounded text-xs font-semibold disabled:opacity-50 transition border border-gray-500"
        >
            + Spawn Random Object
        </button>

        <div className="grid grid-cols-2 gap-2">
            <button
                onClick={() => onRunTask('HOME')}
                disabled={isProcessing || isPlaying || isRecording}
                className="bg-gray-700 hover:bg-gray-600 p-2 rounded text-xs font-semibold disabled:opacity-50 transition"
            >
                Reset Home
            </button>
            <button
                onClick={() => onRunTask('PICK_RANDOM')}
                disabled={isProcessing || isPlaying || isRecording}
                className="bg-orange-700 hover:bg-orange-600 p-2 rounded text-xs font-semibold disabled:opacity-50 transition"
            >
                Pick Random
            </button>
             <button
                onClick={() => onRunTask('PLACE')}
                disabled={isProcessing || isPlaying || isRecording}
                className="bg-gray-700 hover:bg-gray-600 p-2 rounded text-xs font-semibold disabled:opacity-50 transition"
            >
                Place to Zone
            </button>
        </div>
      </div>

      {/* Recording */}
      <div className="pt-4 border-t border-gray-700">
        <h3 className="text-sm uppercase tracking-wider text-gray-400 font-semibold mb-2">Motion Memory</h3>
        <div className="flex gap-2">
            <button 
                onClick={toggleRecording}
                disabled={isPlaying || isProcessing}
                className={`flex-1 flex items-center justify-center gap-2 p-2 rounded text-sm font-bold ${
                    isRecording ? 'bg-red-600 animate-pulse' : 'bg-gray-700 hover:bg-gray-600'
                }`}
            >
                {isRecording ? (
                    <>
                        <span className="w-2 h-2 bg-white rounded-full"></span> STOP
                    </>
                ) : 'RECORD'}
            </button>
            
            <button 
                onClick={playRecording}
                disabled={isRecording || isProcessing || recordedFrames === 0}
                className="flex-1 bg-green-700 hover:bg-green-600 disabled:opacity-30 disabled:hover:bg-green-700 p-2 rounded text-sm font-bold"
            >
                PLAY ({recordedFrames})
            </button>
        </div>
        {isRecording && (
             <p className="text-xs text-center mt-2 text-gray-400">Recording trajectory...</p>
        )}
      </div>
      
      {/* Help */}
      <div className="mt-4 text-xs text-gray-400 border-t border-gray-800 pt-2">
         <p>1. Spawn Object</p>
         <p>2. Use AI or Click 'Pick Random'</p>
      </div>
    </div>
  );
};
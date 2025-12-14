import React, { useEffect } from 'react';
import '@react-three/fiber';
import { useBox, useCylinder } from '@react-three/cannon';
import { Object3D } from 'three';
import { WORLD_CONFIG } from '../types';

export const Floor: React.FC = () => {
  const [ref] = useBox(() => ({
    args: [50, 1, 50],
    position: [0, -0.5, 0],
    type: 'Static',
    material: { friction: 1, restitution: 0 },
  }));

  return (
    <mesh ref={ref as any} receiveShadow>
      <boxGeometry args={[50, 1, 50]} />
      <meshStandardMaterial color="#222" />
    </mesh>
  );
};

export const Workbench: React.FC = () => {
  const [ref] = useBox(() => ({
    args: [3, 2, 3],
    position: [WORLD_CONFIG.tablePosition[0], 1, WORLD_CONFIG.tablePosition[2]], 
    type: 'Static',
    material: { friction: 1, restitution: 0 },
  }));

  return (
    <mesh ref={ref as any} castShadow receiveShadow>
      <boxGeometry args={[3, 2, 3]} />
      <meshStandardMaterial color="#556" />
    </mesh>
  );
};

export const DropZone: React.FC = () => {
  const [ref] = useBox(() => ({
    args: [3, 0.2, 3],
    position: [WORLD_CONFIG.dropZonePosition[0], 0.1, WORLD_CONFIG.dropZonePosition[2]],
    type: 'Static',
    material: { friction: 1 },
  }));

  return (
    <mesh ref={ref as any} receiveShadow>
      <boxGeometry args={[3, 0.2, 3]} />
      <meshStandardMaterial color="#2c3e50" />
      <mesh position={[0, 0.11, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[2.5, 2.5]} />
        <meshBasicMaterial color="#27ae60" opacity={0.5} transparent />
      </mesh>
    </mesh>
  );
};

interface InteractableProps {
  position: [number, number, number];
  color: string;
  name: string;
  onRegister?: (name: string, ref: React.MutableRefObject<Object3D | undefined>) => void;
}

export const InteractableBox: React.FC<InteractableProps> = ({ position, color, name, onRegister }) => {
  const [ref] = useBox(() => ({
    mass: 0.5, // Reduced mass for easier gripping
    args: [0.5, 0.5, 0.5],
    position,
    material: { friction: 0.8, restitution: 0.0 }, // High friction to prevent slipping
    userData: { name, type: 'graspable' },
    linearDamping: 0.5, // Stop sliding
    angularDamping: 0.5, // Stop rolling
  }));

  useEffect(() => {
    if (onRegister && ref) onRegister(name, ref as React.MutableRefObject<Object3D | undefined>);
  }, [onRegister, name, ref]);

  return (
    <mesh ref={ref as any} castShadow receiveShadow userData={{ name, type: 'graspable' }}>
      <boxGeometry args={[0.5, 0.5, 0.5]} />
      <meshStandardMaterial color={color} />
    </mesh>
  );
};

export const InteractableCylinder: React.FC<InteractableProps> = ({ position, color, name, onRegister }) => {
  const [ref] = useCylinder(() => ({
    mass: 0.5,
    args: [0.3, 0.3, 0.6, 16],
    position,
    material: { friction: 0.8, restitution: 0 },
    userData: { name, type: 'graspable' },
    linearDamping: 0.5,
    angularDamping: 0.5,
  }));

  useEffect(() => {
    if (onRegister && ref) onRegister(name, ref as React.MutableRefObject<Object3D | undefined>);
  }, [onRegister, name, ref]);

  return (
    <mesh ref={ref as any} castShadow receiveShadow userData={{ name, type: 'graspable' }}>
      <cylinderGeometry args={[0.3, 0.3, 0.6, 16]} />
      <meshStandardMaterial color={color} />
    </mesh>
  );
};
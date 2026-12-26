import React, { useEffect, useRef, useState } from 'react';
import GameLayout from './GameLayout';

const FPSGame = () => {
  const canvasRef = useRef(null);
  const [unavailable, setUnavailable] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;

    let closed = false;
    let frame = null;
    let renderer;
    let camera;
    let scene;
    let box;
    let observer;
    let locked = false;

    // The scene is static until the camera moves or the window changes size.
    const invalidate = () => {
      if (closed || frame !== null) return;
      frame = requestAnimationFrame(() => {
        frame = null;
        if (!closed) renderer.render(scene, camera);
      });
    };
    const resize = () => {
      if (closed) return;
      const width = Math.max(1, canvas.clientWidth);
      const height = Math.max(1, canvas.clientHeight);
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      invalidate();
    };
    const onLock = () => {
      locked = document.pointerLockElement === canvas;
      if (locked) setMessage('');
    };
    const onMouseMove = (event) => {
      if (!locked) return;
      camera.rotation.y -= event.movementX * 0.002;
      camera.rotation.x -= event.movementY * 0.002;
      invalidate();
    };
    const dispose = () => {
      if (closed) return;
      closed = true;
      if (frame !== null) cancelAnimationFrame(frame);
      observer?.disconnect();
      window.removeEventListener('resize', resize);
      document.removeEventListener('pointerlockchange', onLock);
      canvas.removeEventListener('mousemove', onMouseMove);
      if (document.pointerLockElement === canvas) document.exitPointerLock?.();
      box?.geometry.dispose();
      box?.material.dispose();
      renderer?.dispose();
      renderer?.forceContextLoss();
    };

    const start = async () => {
      if (typeof WebGL2RenderingContext === 'undefined') {
        setUnavailable(true);
        return;
      }
      const THREE = await import('three');
      if (closed) return;
      const context = canvas.getContext('webgl2');
      if (!context) {
        setUnavailable(true);
        return;
      }
      renderer = new THREE.WebGLRenderer({ canvas, context });
      scene = new THREE.Scene();
      camera = new THREE.PerspectiveCamera(75, 1, 0.1, 1000);
      camera.position.set(0, 1.6, 3);
      box = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshNormalMaterial());
      scene.add(box);
      document.addEventListener('pointerlockchange', onLock);
      canvas.addEventListener('mousemove', onMouseMove);
      window.addEventListener('resize', resize);
      if (typeof ResizeObserver !== 'undefined') {
        observer = new ResizeObserver(resize);
        observer.observe(canvas);
      }
      resize();
    };
    start().catch(() => {
      if (!closed) {
        dispose();
        setUnavailable(true);
      }
    });
    return dispose;
  }, []);

  const requestPointerLock = async () => {
    const canvas = canvasRef.current;
    if (!canvas?.requestPointerLock) {
      setMessage('This browser does not support mouse capture.');
      return;
    }
    try {
      await canvas.requestPointerLock();
    } catch {
      setMessage('Mouse capture was denied. Click the preview to try again.');
    }
  };

  return (
    <GameLayout>
      {unavailable ? (
        <p role="status" className="p-4 text-sm text-slate-100">
          WebGL 2 is unavailable. Try opening the 3D preview in a browser with hardware acceleration.
        </p>
      ) : (
        <div className="relative h-full w-full">
          <canvas
            ref={canvasRef}
            onClick={requestPointerLock}
            aria-label="3D preview. Click to look around and press Escape to release the mouse."
            className="h-full w-full"
          />
          {message && <p role="status" className="absolute bottom-2 left-2 bg-black/80 p-2 text-sm text-white">{message}</p>}
        </div>
      )}
    </GameLayout>
  );
};

export default FPSGame;

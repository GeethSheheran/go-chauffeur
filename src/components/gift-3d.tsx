"use client";

import { useEffect, useRef } from "react";
import type { BufferGeometry, Material, WebGLRenderer } from "three";
import styles from "./festive-gifts.module.css";

type Props = {
  color: string;
  yaw: number;
  opening?: boolean;
  size?: number;
  onReady?: () => void;
  onComplete?: () => void;
};

/** Render only while opening; resting gifts use a single frame, not an idle render loop. */
export function Gift3D({ color, yaw, opening = false, size = 96, onReady, onComplete }: Props) {
  const host = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const element = host.current;
    if (!element) return;
    let disposed = false;
    let frame = 0;
    let fallbackTimer: ReturnType<typeof setTimeout> | undefined;
    let renderer: WebGLRenderer | undefined;
    const geometries = new Set<BufferGeometry>();
    const materials = new Set<Material>();
    const fallback = () => {
      if (disposed) return;
      element.dataset.renderer = "fallback";
      onReady?.();
      if (opening) fallbackTimer = setTimeout(() => onComplete?.(), 2400);
    };

    async function mount(element: HTMLSpanElement) {
      try {
        const [T, { RoundedBoxGeometry }] = await Promise.all([
          import("three"), import("three/addons/geometries/RoundedBoxGeometry.js"),
        ]);
        if (disposed) return;
        renderer = new T.WebGLRenderer({ alpha: true, antialias: true, powerPreference: "low-power" });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        // Fixed square buffers avoid resize work throughout the CSS flight animation.
        renderer.setSize(opening ? 320 : size, opening ? 320 : size);
        renderer.setClearColor(0x000000, 0);
        renderer.outputColorSpace = T.SRGBColorSpace;
        renderer.toneMapping = T.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.2;
        element.appendChild(renderer.domElement);
        const scene = new T.Scene();
        const camera = new T.PerspectiveCamera(33, 1, .1, 50);
        camera.position.set(0, 2.3, 6.8);
        camera.lookAt(0, .25, 0);
        scene.add(new T.HemisphereLight(0xffffff, 0x54745b, 3));
        const key = new T.DirectionalLight(0xfff2d6, 5);
        key.position.set(-3, 5, 5);
        scene.add(key);
        const rim = new T.DirectionalLight(0xc0ffdc, 3);
        rim.position.set(4, 2, -2);
        scene.add(rim);
        const paper = new T.MeshPhysicalMaterial({ color, roughness: .32, metalness: .12, clearcoat: .45 });
        const gold = new T.MeshStandardMaterial({ color: "#edc879", metalness: .65, roughness: .23 });
        const inner = new T.MeshStandardMaterial({ color: "#153d2a", roughness: .7 });
        materials.add(paper); materials.add(gold); materials.add(inner);
        const gift = new T.Group();
        gift.rotation.y = yaw;
        scene.add(gift);
        function box(parent: InstanceType<typeof T.Group>, size: [number, number, number], position: [number, number, number], material: Material = paper) {
          const geometry = new RoundedBoxGeometry(...size, 3, .035);
          geometries.add(geometry);
          const mesh = new T.Mesh(geometry, material);
          mesh.position.set(...position);
          parent.add(mesh);
          return mesh;
        }
        // Five walls leave a real cavity visible when the lid lifts.
        box(gift, [1.5, .1, 1.5], [0, -.65, 0], inner);
        box(gift, [1.5, 1.25, .09], [0, 0, .705]);
        box(gift, [1.5, 1.25, .09], [0, 0, -.705]);
        box(gift, [.09, 1.25, 1.32], [.705, 0, 0]);
        box(gift, [.09, 1.25, 1.32], [-.705, 0, 0]);
        for (const direction of [-1, 1]) {
          box(gift, [.23, 1.29, .025], [0, 0, direction * .76], gold);
          box(gift, [.025, 1.29, .23], [direction * .76, 0, 0], gold);
        }
        const lid = new T.Group();
        lid.position.y = .7;
        gift.add(lid);
        box(lid, [1.64, .22, 1.64], [0, 0, 0]);
        box(lid, [.24, .235, 1.66], [0, .01, 0], gold);
        box(lid, [1.66, .235, .24], [0, .012, 0], gold);
        for (const side of [-1, 1]) {
          const geometry = new T.TorusGeometry(.24, .055, 8, 32);
          geometries.add(geometry);
          const loop = new T.Mesh(geometry, gold);
          loop.scale.set(1.25, .65, 1);
          loop.position.set(side * .24, .31, 0);
          loop.rotation.set(-.25, side * .3, side * -.5);
          lid.add(loop);
        }
        box(lid, [.19, .17, .19], [0, .22, 0], gold);
        const sparks = new T.Group();
        gift.add(sparks);
        for (let i = 0; i < 14; i++) {
          const geometry = new T.OctahedronGeometry(.035 + (i % 3) * .012);
          geometries.add(geometry);
          sparks.add(new T.Mesh(geometry, gold));
        }
        sparks.visible = false;
        renderer.render(scene, camera);
        element.dataset.renderer = "three";
        onReady?.();
        if (!opening) return;
        const start = performance.now();
        const render = (now: number) => {
          if (disposed || !renderer) return;
          const elapsed = now - start;
          const spin = Math.min(elapsed / 1350, 1);
          const eased = 1 - (1 - spin) ** 3;
          gift.rotation.y = yaw + eased * Math.PI * 4;
          gift.rotation.z = Math.sin(spin * Math.PI) * .14;
          const lift = Math.min(Math.max((elapsed - 1400) / 700, 0), 1);
          lid.position.set(-.3 * lift, .7 + 1.25 * lift, -.2 * lift);
          lid.rotation.z = -.3 * lift;
          sparks.visible = lift > 0;
          sparks.children.forEach((spark, i) => {
            const angle = i * Math.PI * 2 / 14;
            spark.position.set(Math.cos(angle) * lift * 1.3, .6 + Math.sin(i * 2.4) * lift * .6 + lift * .6, Math.sin(angle) * lift);
            spark.rotation.set(lift * i, lift * 3, 0);
            spark.scale.setScalar(Math.sin(lift * Math.PI) + .2);
          });
          renderer.render(scene, camera);
          if (elapsed < 2400) frame = requestAnimationFrame(render);
          else onComplete?.();
        };
        frame = requestAnimationFrame(render);
      } catch {
        // Devices without WebGL still get a usable gift and the offer.
        renderer?.domElement.remove();
        fallback();
      }
    }
    void mount(element);
    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      clearTimeout(fallbackTimer);
      geometries.forEach((geometry) => geometry.dispose());
      materials.forEach((material) => material.dispose());
      renderer?.dispose();
      renderer?.forceContextLoss();
      renderer?.domElement.remove();
      delete element.dataset.renderer;
    };
  }, [color, yaw, opening, size, onReady, onComplete]);

  return <span ref={host} className={styles.model} aria-hidden="true">
    <span className={styles.fallbackBox}><span /></span>
  </span>;
}

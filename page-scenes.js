// Lazy-loaded 60fps procedural hardware & editorial sculptures.
// Content and navigation remain completely usable without WebGL or motion.
const mounts = [...document.querySelectorAll('[data-scene]')];
const motionPreference = matchMedia('(prefers-reduced-motion: reduce)');
const finePointer = matchMedia('(pointer: fine)');
const saveData = Boolean(navigator.connection?.saveData);
const controllers = new Map();
let THREE = null;
let threeRequest = null;
let animationFrame = 0;
let suspended = document.hidden;
let disposed = false;
let observedReducedMotion = motionPreference.matches;

function hasWebGL() {
    try {
        const probe = document.createElement('canvas');
        return Boolean(probe.getContext('webgl2', { powerPreference: 'low-power' }) || probe.getContext('webgl', { powerPreference: 'low-power' }));
    } catch {
        return false;
    }
}

const webglSupported = mounts.length ? hasWebGL() : false;

const palette = () => document.documentElement.dataset.theme === 'light'
    ? { silver: 0x334155, blue: 0x475569, cyan: 0x64748b, edge: 0x64748b, dim: 0x94a3b8, glow: 0x475569 }
    : { silver: 0xd4d8df, blue: 0x949ba6, cyan: 0xb4bcc8, edge: 0x8b929e, dim: 0x454a54, glow: 0xa6adb8 };

function ensureThree() {
    if (THREE) return Promise.resolve(THREE);
    threeRequest ||= import('./assets/vendor/three.module.min.js').then(mod => {
        THREE = mod;
        return mod;
    });
    return threeRequest;
}

function createScene(host) {
    let renderer;
    const button = host.parentElement.querySelector('[data-scene-toggle]');
    try {
        renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' });
    } catch {
        host.dataset.sceneState = 'fallback';
        host.dataset.motion = 'idle';
        if (button) button.hidden = true;
        return null;
    }

    renderer.setClearColor(0, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.domElement.setAttribute('aria-hidden', 'true');
    renderer.domElement.tabIndex = -1;
    host.append(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 65);
    const sculpture = new THREE.Group();
    scene.add(sculpture);

    scene.add(new THREE.AmbientLight(0xd2e2f7, 1.85));
    const keyLight = new THREE.DirectionalLight(0xffffff, 4.2);
    keyLight.position.set(-4.5, 7.5, 8.5);
    scene.add(keyLight);
    const rimLight = new THREE.DirectionalLight(0x60a5fa, 3.1);
    rimLight.position.set(5.5, -1.5, -5.5);
    scene.add(rimLight);
    const accentLight = new THREE.PointLight(0x38bdf8, 2.2, 16);
    accentLight.position.set(0, 1.5, 4);
    scene.add(accentLight);

    const materials = [];
    const animations = [];
    const pointer = new THREE.Vector2();
    const parallax = new THREE.Vector2();
    const type = host.dataset.scene;
    const controller = { host, visible: true, paused: false, lost: false, time: 1.8, last: 0, frames: 0, dirty: true };

    function lineMaterial(role = 'edge', opacity = 0.62) {
        const material = new THREE.LineBasicMaterial({ color: palette()[role], transparent: true, opacity, depthWrite: false });
        materials.push({ material, role, opacity });
        return material;
    }

    function metal(role = 'silver', opacity = 1, emissiveBoost = 0) {
        const material = new THREE.MeshStandardMaterial({
            color: palette()[role],
            emissive: palette()[emissiveBoost > 0 ? 'glow' : role],
            emissiveIntensity: emissiveBoost,
            metalness: 0.62,
            roughness: 0.26,
            transparent: opacity < 1,
            opacity,
        });
        materials.push({ material, role, opacity, emissiveBoost });
        return material;
    }

    function lines(points, material, parent = sculpture) {
        const geometry = new THREE.BufferGeometry().setFromPoints(points.map(p => new THREE.Vector3(...p)));
        const item = new THREE.LineSegments(geometry, material);
        parent.add(item);
        return item;
    }

    function outlinedBox(width, height, depth, position, parent, fill = false, fillRole = 'blue', fillOpacity = 0.16) {
        const geometry = new THREE.BoxGeometry(width, height, depth);
        const group = new THREE.Group();
        group.position.set(...position);
        group.add(new THREE.LineSegments(new THREE.EdgesGeometry(geometry), lineMaterial('edge', 0.74)));
        if (fill) group.add(new THREE.Mesh(geometry, metal(fillRole, fillOpacity)));
        else geometry.dispose();
        parent.add(group);
        return group;
    }

    function dot(position, radius = 0.048, parent = sculpture, material = metal('silver', 1, 0.22)) {
        const item = new THREE.Mesh(new THREE.IcosahedronGeometry(radius, 1), material);
        item.position.set(...position);
        parent.add(item);
        return item;
    }

    // Subtle ambient bokeh field around sculptures
    function addAmbientDust(count, spreadX, spreadY, spreadZ) {
        const dustGeo = new THREE.BufferGeometry();
        const pos = new Float32Array(count * 3);
        for (let i = 0; i < count; i++) {
            pos[i * 3] = Math.sin(i * 91.7) * spreadX;
            pos[i * 3 + 1] = Math.cos(i * 57.3) * spreadY;
            pos[i * 3 + 2] = Math.sin(i * 33.1) * spreadZ;
        }
        dustGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        const dustMat = new THREE.PointsMaterial({ color: palette().cyan, size: 0.042, transparent: true, opacity: 0.36, depthWrite: false });
        materials.push({ material: dustMat, role: 'cyan', opacity: 0.36 });
        const dust = new THREE.Points(dustGeo, dustMat);
        sculpture.add(dust);
        return dust;
    }

    if (type === 'lattice') {
        const frameGeometry = new THREE.IcosahedronGeometry(2.08, 0);
        const frame = new THREE.LineSegments(new THREE.EdgesGeometry(frameGeometry), lineMaterial('edge', 0.54));
        sculpture.add(frame);

        const vertices = frameGeometry.getAttribute('position');
        const unique = new Map();
        for (let i = 0; i < vertices.count; i++) {
            const p = [vertices.getX(i), vertices.getY(i), vertices.getZ(i)];
            unique.set(p.map(n => n.toFixed(3)).join(','), p);
        }
        const uniqueVertices = [...unique.values()];
        const nodeMaterial = metal('silver', 1, 0.18);
        uniqueVertices.forEach(p => dot(p, 0.072, sculpture, nodeMaterial));
        frameGeometry.dispose();

        const heart = new THREE.Mesh(new THREE.OctahedronGeometry(0.84, 0), metal('cyan', 0.92, 0.25));
        heart.rotation.set(0.35, 0.2, 0.1);
        sculpture.add(heart);

        const inner = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.OctahedronGeometry(1.24, 0)), lineMaterial('blue', 0.58));
        sculpture.add(inner);

        const links = uniqueVertices.flatMap(p => [[0, 0, 0], p]);
        lines(links, lineMaterial('dim', 0.28));

        const beltA = new THREE.Mesh(new THREE.TorusGeometry(2.55, 0.011, 6, 128), metal('blue', 0.72, 0.12));
        beltA.rotation.set(Math.PI / 2.5, 0.14, 0.2);
        sculpture.add(beltA);

        const beltB = new THREE.Mesh(new THREE.TorusGeometry(2.26, 0.008, 6, 120), metal('silver', 0.45));
        beltB.rotation.set(-Math.PI / 3.1, 0.5, -0.25);
        sculpture.add(beltB);

        // Animated signal pulses streaming along lattice spokes
        const pulseMat = metal('cyan', 1, 0.55);
        const pulses = uniqueVertices.slice(0, 6).map((target, idx) => ({
            mesh: dot([0, 0, 0], 0.045, sculpture, pulseMat),
            target: new THREE.Vector3(...target),
            offset: idx * 0.37,
        }));
        const origin = new THREE.Vector3(0, 0, 0);
        const dust = addAmbientDust(36, 3.1, 2.4, 2.2);

        animations.push(time => {
            sculpture.position.y = Math.sin(time * 0.65) * 0.07;
            sculpture.rotation.set(0.16 + parallax.y * 0.14, time * 0.16 + parallax.x * 0.2, -0.08);
            heart.rotation.y = -0.2 + time * 0.32;
            heart.rotation.x = 0.35 + Math.sin(time * 0.5) * 0.12;
            inner.rotation.set(time * 0.1, -time * 0.2, 0.1);
            beltB.rotation.z = -0.25 + time * 0.12;
            dust.rotation.y = -time * 0.06;
            pulses.forEach(p => {
                const t = ((time * 0.48 + p.offset) % 1);
                const pingPong = t < 0.5 ? t * 2 : (1 - t) * 2;
                p.mesh.position.lerpVectors(origin, p.target, pingPong);
            });
        });
        camera.position.set(0, 0.1, 10.6);
    } else if (type === 'waveform') {
        const geometry = new THREE.BufferGeometry();
        const lanes = 42, segments = 156;
        const positions = new Float32Array(lanes * segments * 6);
        const values = new Float32Array(lanes * segments * 2);
        let vertex = 0;
        for (let lane = 0; lane < lanes; lane++) {
            for (let segment = 0; segment < segments; segment++) {
                for (let endpoint = 0; endpoint < 2; endpoint++) {
                    positions[vertex * 3] = ((segment + endpoint) / segments - 0.5) * 7.2;
                    values[vertex] = (lane / (lanes - 1)) * 2 - 1;
                    vertex++;
                }
            }
        }
        geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        geometry.setAttribute('aLane', new THREE.BufferAttribute(values, 1));
        geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 6.5);

        const uniforms = { uTime: { value: 1.8 }, uLight: { value: 0 } };
        const waveMaterial = new THREE.ShaderMaterial({
            uniforms,
            transparent: true,
            depthWrite: false,
            vertexShader: `
                uniform float uTime;
                attribute float aLane;
                varying float vFade;
                varying float vLane;
                varying float vAmp;
                void main() {
                    float x = position.x;
                    float envelope = exp(-x * x * 0.18);
                    float pulse = sin(x * 3.1 - uTime * 1.15) * envelope;
                    float harmonic = cos(x * 5.2 + uTime * 0.75 + aLane * 2.1) * envelope * 0.28;
                    float phase = aLane * 1.55;
                    float y = pulse * (1.18 + aLane * 0.24) + harmonic + sin(x * 1.1 + phase) * 0.24;
                    vec3 p = vec3(x, y, aLane * 1.55);
                    vFade = smoothstep(0.0, 1.15, 3.6 - abs(x));
                    vLane = abs(aLane);
                    vAmp = clamp((abs(y) / 1.45), 0.0, 1.0);
                    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
                }
            `,
            fragmentShader: `
                uniform float uLight;
                varying float vFade;
                varying float vLane;
                varying float vAmp;
                void main() {
                    vec3 darkCol = mix(vec3(0.42, 0.46, 0.52), vec3(0.76, 0.80, 0.85), vAmp);
                    darkCol = mix(darkCol, vec3(0.90, 0.92, 0.95), pow(vLane, 1.8) * 0.55);
                    vec3 lightCol = mix(vec3(0.32, 0.37, 0.45), vec3(0.14, 0.18, 0.24), vAmp);
                    vec3 col = mix(darkCol, lightCol, uLight);
                    gl_FragColor = vec4(col, (0.24 + vLane * 0.26 + vAmp * 0.16) * vFade);
                }
            `,
        });
        materials.push({ material: waveMaterial, uniforms });
        sculpture.add(new THREE.LineSegments(geometry, waveMaterial));

        lines([[-3.4, -1.75, 0], [3.4, -1.75, 0]], lineMaterial('dim', 0.45));
        const ticks = [];
        for (let i = -6; i <= 6; i++) {
            const h = i % 3 === 0 ? 0.12 : 0.06;
            ticks.push([i * 0.5, -1.75 - h, 0], [i * 0.5, -1.75 + h, 0]);
        }
        lines(ticks, lineMaterial('edge', 0.34));
        const dust = addAmbientDust(28, 3.6, 1.8, 1.6);

        animations.push(time => {
            uniforms.uTime.value = time;
            sculpture.position.y = Math.sin(time * 0.6) * 0.05;
            sculpture.rotation.set(0.38 + parallax.y * 0.14, -0.18 + parallax.x * 0.2, -0.11);
            dust.rotation.y = time * 0.04;
        });
        camera.position.set(0, 0, 12);
    } else if (type === 'rig') {
        // Desk surface & legs
        outlinedBox(5.7, 0.12, 2.7, [0, -1.16, 0], sculpture, true, 'blue', 0.14);
        outlinedBox(0.09, 1.45, 0.09, [-2.2, -1.91, 0.78], sculpture);
        outlinedBox(0.09, 1.45, 0.09, [2.2, -1.91, 0.78], sculpture);
        outlinedBox(0.09, 1.45, 0.09, [-2.2, -1.91, -0.78], sculpture);
        outlinedBox(0.09, 1.45, 0.09, [2.2, -1.91, -0.78], sculpture);

        // Primary display + stand
        outlinedBox(2.7, 1.66, 0.11, [-0.72, 0.2, -0.68], sculpture, true, 'cyan', 0.18);
        outlinedBox(0.11, 0.48, 0.1, [-0.72, -0.84, -0.68], sculpture);
        outlinedBox(0.78, 0.04, 0.44, [-0.72, -1.06, -0.62], sculpture);

        // Studio monitors (left & right speakers)
        outlinedBox(0.42, 0.68, 0.42, [-2.38, -0.74, -0.52], sculpture, true, 'silver', 0.15);
        outlinedBox(0.42, 0.68, 0.42, [0.92, -0.74, -0.52], sculpture, true, 'silver', 0.15);

        // Mechanical keyboard & mouse + deskmat
        outlinedBox(2.35, 0.02, 0.92, [-0.38, -1.09, 0.52], sculpture, true, 'dim', 0.1);
        outlinedBox(1.52, 0.08, 0.52, [-0.72, -1.03, 0.52], sculpture, true, 'silver', 0.22);
        outlinedBox(0.32, 0.08, 0.46, [0.48, -1.03, 0.52], sculpture, true, 'cyan', 0.22);

        // SFF Workstation Tower + internals
        const tower = outlinedBox(1.14, 2.34, 1.38, [1.98, 0.05, -0.18], sculpture, true, 'blue', 0.15);
        const parts = new THREE.Group();
        parts.position.copy(tower.position);
        sculpture.add(parts);
        outlinedBox(0.5, 0.48, 0.08, [0, 0.48, 0.38], parts, true, 'cyan', 0.26); // CPU cooler
        outlinedBox(0.8, 0.15, 0.74, [0, -0.14, 0], parts, true, 'blue', 0.24);    // GPU
        outlinedBox(0.11, 0.68, 0.06, [0.34, 0.48, 0.36], parts, true, 'silver', 0.3); // RAM

        const fanMaterial = metal('silver', 0.68, 0.12);
        const fans = [];
        for (let i = 0; i < 2; i++) {
            const fan = new THREE.Group();
            fan.position.set(0, 0.58 - i * 0.96, 0.7);
            fan.add(new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.014, 6, 40), fanMaterial));
            for (let spoke = 0; spoke < 6; spoke++) {
                const angle = spoke * (Math.PI / 3);
                const blade = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.24, 0.015), fanMaterial);
                blade.position.set(Math.sin(angle) * 0.14, Math.cos(angle) * 0.14, 0);
                blade.rotation.z = -angle + 0.32;
                fan.add(blade);
            }
            parts.add(fan);
            fans.push(fan);
        }

        // Data circuit traces with multiple traveling signal packets
        const circuit = [
            [1.96, -0.58, 0.36],
            [0.88, -0.58, 0.36],
            [0.88, -0.88, 0.36],
            [-0.72, -0.88, 0.36],
            [-0.72, -0.82, -0.56],
        ];
        const circuitPoints = circuit.map(p => new THREE.Vector3(...p));
        sculpture.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(circuitPoints), lineMaterial('cyan', 0.72)));

        const packetMat = metal('cyan', 1, 0.6);
        const packets = [0, 1.35, 2.7].map(offset => ({
            mesh: dot(circuit[0], 0.052, sculpture, packetMat),
            offset,
        }));

        const grid = new THREE.GridHelper(6.4, 14, 0x60a5fa, 0x33465f);
        grid.position.y = -2.66;
        grid.material.transparent = true;
        grid.material.opacity = 0.15;
        materials.push({ material: grid.material, role: 'dim', opacity: 0.15 });
        sculpture.add(grid);

        animations.push(time => {
            sculpture.position.y = Math.sin(time * 0.55) * 0.045;
            sculpture.rotation.y = -0.14 + Math.sin(time * 0.22) * 0.045 + parallax.x * 0.15;
            sculpture.rotation.x = parallax.y * 0.08;
            fans.forEach((fan, idx) => { fan.rotation.z = time * (idx === 0 ? 1.85 : -1.65); });
            packets.forEach(pkt => {
                const step = (time * 0.85 + pkt.offset) % (circuit.length - 1);
                const idx = Math.floor(step);
                pkt.mesh.position.lerpVectors(circuitPoints[idx], circuitPoints[idx + 1], step - idx);
            });
        });
        camera.position.set(8.5, 5.7, 10.2);
        camera.lookAt(0, -0.35, 0);
    } else {
        // Gyroscopic orbital precision sculpture
        const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.66, 2), metal('silver', 1, 0.18));
        sculpture.add(core);
        const coreWire = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(0.82, 1)), lineMaterial('cyan', 0.42));
        sculpture.add(coreWire);

        const rings = [];
        const satellites = [];
        for (let i = 0; i < 3; i++) {
            const ring = new THREE.Group();
            ring.rotation.set(0.42 + i * 0.65, i * 0.8, i * 0.7);
            ring.add(new THREE.Mesh(
                new THREE.TorusGeometry(1.42 + i * 0.4, 0.013 + i * 0.002, 8, 128),
                metal(i === 1 ? 'cyan' : 'silver', 0.7, i === 1 ? 0.2 : 0.08)
            ));
            const satellite = dot([1.42 + i * 0.4, 0, 0], 0.075 + i * 0.02, ring, metal('cyan', 1, 0.45));
            sculpture.add(ring);
            rings.push(ring);
            satellites.push(satellite);
        }

        const outer = new THREE.LineLoop(
            new THREE.BufferGeometry().setFromPoints(
                Array.from({ length: 128 }, (_, i) => new THREE.Vector3(Math.cos((i / 128) * Math.PI * 2) * 2.82, Math.sin((i / 128) * Math.PI * 2) * 2.82, 0))
            ),
            lineMaterial('dim', 0.28)
        );
        outer.rotation.x = 0.68;
        sculpture.add(outer);
        const dust = addAmbientDust(34, 3.0, 2.2, 2.0);

        animations.push(time => {
            sculpture.position.y = Math.sin(time * 0.6) * 0.06;
            sculpture.rotation.set(parallax.y * 0.13, time * 0.12 + parallax.x * 0.18, -0.18);
            core.rotation.set(time * 0.18, time * 0.26, 0);
            coreWire.rotation.set(-time * 0.14, time * 0.2, 0.2);
            satellites.forEach((satellite, i) => {
                const angle = time * (0.42 + i * 0.11) + i * 1.8;
                const radius = 1.42 + i * 0.4;
                satellite.position.set(Math.cos(angle) * radius, Math.sin(angle) * radius, 0);
            });
            rings[0].rotation.z = time * 0.08;
            rings[1].rotation.y = 0.8 + Math.sin(time * 0.35) * 0.22;
            rings[2].rotation.x = 1.72 + Math.cos(time * 0.28) * 0.18;
            dust.rotation.y = -time * 0.05;
        });
        camera.position.set(0, 0.1, 10.7);
    }

    const defaultCamera = camera.position.clone();
    const applyTheme = () => {
        const colors = palette();
        const isLight = document.documentElement.dataset.theme === 'light';
        materials.forEach(({ material, role, opacity, uniforms, emissiveBoost }) => {
            if (uniforms) uniforms.uLight.value = isLight ? 1 : 0;
            else {
                material.color.setHex(colors[role]);
                if (material.emissive && emissiveBoost) {
                    material.emissive.setHex(colors.glow);
                    material.emissiveIntensity = isLight ? emissiveBoost * 0.35 : emissiveBoost;
                }
                material.opacity = opacity;
            }
        });
        controller.dirty = true;
        paintStatic();
    };

    const animate = () => (motionPreference.matches || saveData) ? false : controller.visible && !controller.paused && !controller.lost && !suspended;
    const paint = () => {
        if (controller.lost || disposed || suspended || !controller.visible) return;
        parallax.lerp(pointer, 0.065);
        animations.forEach(update => update(controller.time));
        renderer.render(scene, camera);
        host.dataset.frames = String(++controller.frames);
        controller.dirty = false;
    };
    const paintStatic = () => {
        if (controller.dirty) paint();
    };
    const sync = () => {
        host.dataset.motion = controller.lost ? 'idle' : motionPreference.matches ? 'reduced' : controller.paused ? 'paused' : controller.visible && !suspended && !saveData ? 'running' : 'idle';
        if (button) {
            button.hidden = motionPreference.matches || controller.lost || saveData;
            button.setAttribute('aria-pressed', String(controller.paused));
            button.textContent = controller.paused ? 'Resume motion' : 'Pause motion';
        }
        if (motionPreference.matches) { pointer.set(0, 0); parallax.set(0, 0); }
        controller.dirty = true;
        paintStatic();
        schedule();
    };
    const resize = () => {
        const width = host.clientWidth, height = host.clientHeight;
        if (!width || !height) return;
        renderer.setPixelRatio(Math.min(devicePixelRatio || 1, innerWidth < 768 ? 1.25 : 1.75));
        renderer.setSize(width, height, false);
        camera.aspect = width / height;
        camera.position.copy(defaultCamera).multiplyScalar(Math.max(1, (type === 'rig' ? 0.98 : 1.15) / camera.aspect));
        camera.updateProjectionMatrix();
        controller.dirty = true;
        paintStatic();
    };
    const onPointer = event => {
        if (motionPreference.matches || !finePointer.matches || event.pointerType === 'touch') return;
        const rect = host.getBoundingClientRect();
        pointer.set(
            Math.max(-1, Math.min(1, ((event.clientX - rect.left) / rect.width) * 2 - 1)),
            Math.max(-1, Math.min(1, -(((event.clientY - rect.top) / rect.height) * 2 - 1)))
        );
    };
    const onLeave = () => pointer.set(0, 0);
    const onToggle = () => { controller.paused = !controller.paused; sync(); };

    host.parentElement.addEventListener('pointermove', onPointer, { passive: true });
    host.parentElement.addEventListener('pointerleave', onLeave);
    button?.addEventListener('click', onToggle);

    renderer.domElement.addEventListener('webglcontextlost', event => {
        event.preventDefault();
        controller.lost = true;
        host.dataset.sceneState = 'fallback';
        sync();
    });
    renderer.domElement.addEventListener('webglcontextrestored', () => {
        controller.lost = false;
        host.dataset.sceneState = 'ready';
        resize();
        sync();
    });

    let resizeFrame = 0;
    const sizeObserver = new ResizeObserver(() => {
        if (!resizeFrame) resizeFrame = requestAnimationFrame(() => { resizeFrame = 0; resize(); });
    });
    sizeObserver.observe(host);

    controller.sync = sync;
    controller.tick = timestamp => {
        if (!animate()) return;
        const dt = controller.last ? Math.min(0.05, (timestamp - controller.last) / 1000) : 0.016;
        controller.last = timestamp;
        controller.time += dt;
        paint();
    };
    controller.shouldAnimate = animate;
    controller.theme = applyTheme;
    controller.dispose = () => {
        sizeObserver.disconnect();
        host.parentElement.removeEventListener('pointermove', onPointer);
        host.parentElement.removeEventListener('pointerleave', onLeave);
        button?.removeEventListener('click', onToggle);
        const geometries = new Set();
        scene.traverse(object => { if (object.geometry) geometries.add(object.geometry); });
        geometries.forEach(geometry => geometry.dispose());
        new Set(materials.map(item => item.material)).forEach(material => material.dispose());
        renderer.dispose();
        renderer.forceContextLoss();
        renderer.domElement.remove();
    };

    host.dataset.sceneState = 'ready';
    applyTheme();
    resize();
    sync();
    return controller;
}

function reconcileMotionPreference() {
    if (disposed || observedReducedMotion === motionPreference.matches) return;
    observedReducedMotion = motionPreference.matches;
    if (observedReducedMotion) {
        cancelAnimationFrame(animationFrame);
        animationFrame = 0;
        mounts.forEach(host => {
            if (!controllers.has(host) && host.dataset.sceneState !== 'fallback') {
                host.dataset.sceneState = 'static';
                host.dataset.motion = 'reduced';
                const btn = host.parentElement.querySelector('[data-scene-toggle]');
                if (btn) btn.hidden = true;
            }
        });
    }
    controllers.forEach(controller => controller.sync());
}

function schedule() {
    reconcileMotionPreference();
    if (animationFrame || disposed || suspended || ![...controllers.values()].some(controller => controller.shouldAnimate())) return;
    animationFrame = requestAnimationFrame(timestamp => {
        animationFrame = 0;
        reconcileMotionPreference();
        controllers.forEach(controller => controller.tick(timestamp));
        schedule();
    });
}

async function mountHostIfNeeded(host, isIntersecting) {
    let controller = controllers.get(host);
    if (!controller && isIntersecting && host.dataset.sceneState !== 'fallback') {
        if (!webglSupported) {
            host.dataset.sceneState = 'fallback';
            host.dataset.motion = 'idle';
            const btn = host.parentElement.querySelector('[data-scene-toggle]');
            if (btn) btn.hidden = true;
            return;
        }
        if (motionPreference.matches || saveData) {
            host.dataset.sceneState = 'static';
            host.dataset.motion = 'reduced';
            const btn = host.parentElement.querySelector('[data-scene-toggle]');
            if (btn) btn.hidden = true;
            return;
        }
        if (host.dataset.booting === 'true') return;
        host.dataset.booting = 'true';
        try {
            await ensureThree();
            if (disposed) return;
            controller = createScene(host);
            if (controller) controllers.set(host, controller);
        } catch {
            host.dataset.sceneState = 'fallback';
            host.dataset.motion = 'idle';
        } finally {
            delete host.dataset.booting;
        }
    }
    if (controller) {
        controller.visible = isIntersecting;
        controller.last = performance.now();
        controller.sync();
    }
    schedule();
}

const intersectingHosts = new Set();
const visibility = new IntersectionObserver(entries => {
    entries.forEach(entry => {
        if (entry.isIntersecting) intersectingHosts.add(entry.target);
        else intersectingHosts.delete(entry.target);
        mountHostIfNeeded(entry.target, entry.isIntersecting);
    });
}, { threshold: 0.01, rootMargin: '100px' });

mounts.forEach(host => {
    const button = host.parentElement.querySelector('[data-scene-toggle]');
    if (button) button.hidden = true;
    host.dataset.frames = '0';
    if (!webglSupported) {
        host.dataset.sceneState = 'fallback';
        host.dataset.motion = 'idle';
    } else if (motionPreference.matches || saveData) {
        host.dataset.sceneState = 'static';
        host.dataset.motion = 'reduced';
        visibility.observe(host);
    } else {
        host.dataset.sceneState = 'pending';
        host.dataset.motion = 'idle';
        visibility.observe(host);
    }
});

const theme = new MutationObserver(() => controllers.forEach(controller => controller.theme()));
theme.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

const syncAll = () => {
    suspended = document.hidden;
    observedReducedMotion = motionPreference.matches;
    if (suspended) { cancelAnimationFrame(animationFrame); animationFrame = 0; }
    controllers.forEach(controller => { controller.last = performance.now(); controller.sync(); });
    schedule();
};

const onMotionChange = () => {
    reconcileMotionPreference();
    if (!motionPreference.matches) {
        intersectingHosts.forEach(host => mountHostIfNeeded(host, true));
    }
    schedule();
};

motionPreference.addEventListener('change', onMotionChange);
document.addEventListener('visibilitychange', syncAll);
window.addEventListener('pagehide', event => {
    cancelAnimationFrame(animationFrame);
    animationFrame = 0;
    suspended = true;
    if (event.persisted) controllers.forEach(controller => controller.sync());
    else {
        disposed = true;
        visibility.disconnect();
        theme.disconnect();
        motionPreference.removeEventListener('change', onMotionChange);
        document.removeEventListener('visibilitychange', syncAll);
        controllers.forEach(controller => controller.dispose());
        controllers.clear();
    }
});
window.addEventListener('pageshow', event => { if (event.persisted) syncAll(); });

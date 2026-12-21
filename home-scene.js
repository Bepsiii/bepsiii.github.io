// Lazy-loaded GPU parametric wavefront & bokeh particle field for the homepage hero.
const host = document.getElementById('hero-scene');
const hero = host?.closest('.home-hero');
const toggle = document.getElementById('scene-toggle');

function hasWebGL() {
    try {
        const probe = document.createElement('canvas');
        return Boolean(probe.getContext('webgl2', { powerPreference: 'low-power' }) || probe.getContext('webgl', { powerPreference: 'low-power' }));
    } catch {
        return false;
    }
}

if (host && hero) {
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const saveData = Boolean(navigator.connection?.saveData);
    let threePromise = null;
    let bootStarted = false;
    let active = true;

    if (!hasWebGL()) {
        host.dataset.sceneState = 'fallback';
        host.dataset.motion = 'idle';
        if (toggle) toggle.hidden = true;
    } else {
        const setStaticReducedState = () => {
            host.dataset.sceneState ||= 'static';
            host.dataset.motion = 'reduced';
            if (toggle) toggle.hidden = true;
        };

        const bootScene = async () => {
            if (bootStarted) return;
            bootStarted = true;
            try {
                threePromise ||= import('./assets/vendor/three.module.min.js');
                const THREE = await threePromise;
                let renderer;
                try {
                    renderer = new THREE.WebGLRenderer({
                        alpha: true,
                        antialias: innerWidth >= 1024,
                        powerPreference: 'low-power',
                    });
                } catch {
                    host.dataset.sceneState = 'fallback';
                    host.dataset.motion = 'idle';
                    if (toggle) toggle.hidden = true;
                    return;
                }

                const scene = new THREE.Scene();
                const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 90);
                camera.position.set(0, 0.15, 15);

                const uniforms = {
                    uTime: { value: 0 },
                    uPointer: { value: new THREE.Vector2() },
                    uScroll: { value: 0 },
                    uLight: { value: document.documentElement.dataset.theme === 'light' ? 1 : 0 },
                    uPixelRatio: { value: Math.min(devicePixelRatio || 1, 1.75) },
                };

                const createRibbon = (lanes, segments, scaleZ, phaseOffset, opacityScale) => {
                    const geometry = new THREE.BufferGeometry();
                    const positions = new Float32Array(lanes * segments * 6);
                    const laneValues = new Float32Array(lanes * segments * 2);
                    let v = 0;
                    for (let lane = 0; lane < lanes; lane++) {
                        const laneNorm = (lane / (lanes - 1)) * 2 - 1;
                        for (let seg = 0; seg < segments; seg++) {
                            for (let end = 0; end < 2; end++) {
                                positions[v * 3] = ((seg + end) / segments - 0.5) * 23;
                                positions[v * 3 + 1] = phaseOffset;
                                positions[v * 3 + 2] = scaleZ;
                                laneValues[v] = laneNorm;
                                v++;
                            }
                        }
                    }
                    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
                    geometry.setAttribute('aLane', new THREE.BufferAttribute(laneValues, 1));
                    geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 34);

                    const material = new THREE.ShaderMaterial({
                        uniforms,
                        transparent: true,
                        depthWrite: false,
                        blending: THREE.NormalBlending,
                        vertexShader: `
                            uniform float uTime;
                            uniform vec2 uPointer;
                            uniform float uScroll;
                            attribute float aLane;
                            varying float vLane;
                            varying float vFade;
                            varying float vCrest;
                            void main() {
                                float x = position.x;
                                float phase = position.y;
                                float depthScale = position.z;
                                float lane = aLane;

                                float twist = x * 0.42 + sin(x * 0.25 + uTime * 0.16 + phase) * 0.48 + uTime * 0.09;
                                float envelope = 0.52 + 0.48 * cos(x * 0.145);
                                float secondary = cos(x * 0.65 - uTime * 0.14 + lane * 1.3) * 0.26 * envelope;

                                vec3 p = vec3(
                                    x,
                                    lane * cos(twist) * 2.05 + secondary,
                                    lane * sin(twist) * 2.75 * depthScale + (depthScale - 1.0) * 3.0
                                );

                                float pointerDist = exp(-pow(x - uPointer.x * 6.0, 2.0) * 0.08);
                                p.y += sin(x * 0.4 + uTime * 0.16 + phase) * 0.95 - 1.85;
                                p.y += uPointer.y * (0.28 + pointerDist * 0.35) + uScroll * 0.7;
                                p.z += uPointer.x * 0.32 + sin(x * 0.54 - uTime * 0.12) * envelope * 0.8;

                                vLane = abs(lane);
                                vCrest = clamp((p.y + 3.0) * 0.18 + pointerDist * 0.28, 0.0, 1.0);
                                vFade = smoothstep(0.0, 1.8, 11.4 - abs(x)) * ${opacityScale.toFixed(3)};
                                gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
                            }
                        `,
                        fragmentShader: `
                            uniform float uLight;
                            varying float vLane;
                            varying float vFade;
                            varying float vCrest;
                            void main() {
                                vec3 darkBase = mix(vec3(0.26, 0.30, 0.38), vec3(0.32, 0.53, 0.95), vCrest);
                                vec3 darkEdge = mix(darkBase, vec3(0.84, 0.90, 0.98), pow(vLane, 2.0));
                                vec3 lightBase = mix(vec3(0.32, 0.37, 0.46), vec3(0.15, 0.35, 0.82), vCrest);
                                vec3 lightEdge = mix(lightBase, vec3(0.10, 0.16, 0.28), pow(vLane, 1.8));

                                vec3 color = mix(darkEdge, lightEdge, uLight);
                                float rim = pow(vLane, 2.6) * 0.24;
                                float core = (0.04 + vCrest * 0.045);
                                float alpha = (core + rim) * vFade * mix(1.0, 0.72, uLight);
                                gl_FragColor = vec4(color, alpha);
                            }
                        `,
                    });

                    return { mesh: new THREE.LineSegments(geometry, material), geometry, material };
                };

                const primary = createRibbon(innerWidth < 768 ? 56 : 84, innerWidth < 768 ? 150 : 210, 1.0, 0.0, 1.0);
                primary.mesh.rotation.z = -0.15;
                scene.add(primary.mesh);

                const secondary = createRibbon(innerWidth < 768 ? 24 : 36, innerWidth < 768 ? 110 : 150, 0.72, 2.1, 0.46);
                secondary.mesh.rotation.z = 0.08;
                secondary.mesh.position.set(0, 0.35, -2.4);
                scene.add(secondary.mesh);

                // Custom soft-bokeh radial particle shader
                const particleCount = innerWidth < 768 ? 110 : 210;
                const particles = new THREE.BufferGeometry();
                const particlePositions = new Float32Array(particleCount * 3);
                const particleSeeds = new Float32Array(particleCount * 2);
                for (let i = 0; i < particleCount; i++) {
                    particlePositions[i * 3] = Math.sin(i * 127.1) * 12.5;
                    particlePositions[i * 3 + 1] = Math.sin(i * 311.7) * 5.6 - 0.5;
                    particlePositions[i * 3 + 2] = Math.cos(i * 74.3) * 5.2 - 2.6;
                    particleSeeds[i * 2] = 0.45 + (i % 9) * 0.14;
                    particleSeeds[i * 2 + 1] = i * 0.73;
                }
                particles.setAttribute('position', new THREE.BufferAttribute(particlePositions, 3));
                particles.setAttribute('aSeed', new THREE.BufferAttribute(particleSeeds, 2));

                const particleMaterial = new THREE.ShaderMaterial({
                    uniforms,
                    transparent: true,
                    depthWrite: false,
                    vertexShader: `
                        uniform float uTime;
                        uniform vec2 uPointer;
                        uniform float uPixelRatio;
                        attribute vec2 aSeed;
                        varying float vTwinkle;
                        void main() {
                            vec3 p = position;
                            p.y += sin(uTime * 0.35 * aSeed.x + aSeed.y) * 0.38;
                            p.x += cos(uTime * 0.22 * aSeed.x + aSeed.y) * 0.26 + uPointer.x * 0.35;
                            vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
                            vTwinkle = 0.5 + 0.5 * sin(uTime * 1.15 * aSeed.x + aSeed.y * 2.3);
                            gl_PointSize = clamp((24.0 * aSeed.x * uPixelRatio) / -mvPosition.z, 1.5, 6.5);
                            gl_Position = projectionMatrix * mvPosition;
                        }
                    `,
                    fragmentShader: `
                        uniform float uLight;
                        varying float vTwinkle;
                        void main() {
                            float d = length(gl_PointCoord - vec2(0.5));
                            if (d > 0.5) discard;
                            float glow = smoothstep(0.5, 0.05, d);
                            vec3 col = mix(vec3(0.54, 0.72, 0.98), vec3(0.18, 0.36, 0.75), uLight);
                            gl_FragColor = vec4(col, glow * (0.09 + vTwinkle * 0.14) * mix(1.0, 0.50, uLight));
                        }
                    `,
                });
                const points = new THREE.Points(particles, particleMaterial);
                scene.add(points);

                const updateDpr = () => {
                    const dpr = Math.min(devicePixelRatio || 1, innerWidth < 768 ? 1.25 : 1.75);
                    renderer.setPixelRatio(dpr);
                    uniforms.uPixelRatio.value = dpr;
                };
                updateDpr();
                renderer.setClearColor(0, 0);
                renderer.domElement.setAttribute('aria-hidden', 'true');
                host.append(renderer.domElement);
                host.dataset.sceneState = 'ready';

                const pointer = new THREE.Vector2();
                let frame = 0, paused = false, disposed = false, contextLost = false, elapsed = 0, last = 0, rendered = 0;

                const paint = () => {
                    if (disposed || contextLost) return;
                    uniforms.uLight.value = document.documentElement.dataset.theme === 'light' ? 1 : 0;
                    uniforms.uPointer.value.lerp(pointer, 0.055);
                    uniforms.uScroll.value = Math.min(1, Math.max(0, -hero.getBoundingClientRect().top / Math.max(1, hero.offsetHeight)));
                    uniforms.uTime.value = elapsed;
                    points.rotation.y = elapsed * 0.018;
                    renderer.render(scene, camera);
                    host.dataset.frames = String(++rendered);
                };

                const loop = timestamp => {
                    frame = 0;
                    if (disposed || contextLost || !active || paused || document.hidden) return;
                    if (reduced.matches) { sync(); return; }
                    const dt = last ? Math.min((timestamp - last) / 1000, 0.05) : 0.016;
                    last = timestamp;
                    elapsed += dt;
                    paint();
                    frame = requestAnimationFrame(loop);
                };

                const sync = () => {
                    cancelAnimationFrame(frame);
                    frame = 0;
                    host.dataset.motion = contextLost ? 'idle' : reduced.matches ? 'reduced' : paused ? 'paused' : active && !document.hidden ? 'running' : 'idle';
                    if (toggle) toggle.hidden = reduced.matches || contextLost || saveData;
                    if (!disposed) paint();
                    if (!disposed && !contextLost && !reduced.matches && !saveData && active && !paused && !document.hidden) {
                        last = performance.now();
                        frame = requestAnimationFrame(loop);
                    }
                };

                const resize = () => {
                    const width = host.clientWidth, height = host.clientHeight;
                    if (!width || !height) return;
                    updateDpr();
                    renderer.setSize(width, height, false);
                    camera.aspect = width / height;
                    camera.position.z = width < 768 ? 19.5 : 15;
                    camera.updateProjectionMatrix();
                    paint();
                };

                let resizeFrame = 0;
                const sizes = new ResizeObserver(() => {
                    if (!resizeFrame) resizeFrame = requestAnimationFrame(() => { resizeFrame = 0; resize(); });
                });
                sizes.observe(host);
                const visibility = new IntersectionObserver(entries => {
                    active = entries[0].isIntersecting;
                    sync();
                }, { threshold: 0.01 });
                visibility.observe(hero);
                const theme = new MutationObserver(() => paint());
                theme.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

                hero.addEventListener('pointermove', event => {
                    if (reduced.matches || event.pointerType === 'touch') return;
                    const rect = hero.getBoundingClientRect();
                    pointer.set(
                        ((event.clientX - rect.left) / rect.width) * 2 - 1,
                        -(((event.clientY - rect.top) / rect.height) * 2 - 1)
                    );
                }, { passive: true });
                hero.addEventListener('pointerleave', () => pointer.set(0, 0));

                toggle?.addEventListener('click', () => {
                    paused = !paused;
                    toggle.setAttribute('aria-pressed', String(paused));
                    toggle.textContent = paused ? 'Resume motion' : 'Pause motion';
                    sync();
                });

                reduced.addEventListener('change', sync);
                document.addEventListener('visibilitychange', sync);
                renderer.domElement.addEventListener('webglcontextlost', event => {
                    event.preventDefault();
                    contextLost = true;
                    sync();
                    host.dataset.sceneState = 'fallback';
                });
                renderer.domElement.addEventListener('webglcontextrestored', () => {
                    contextLost = false;
                    host.dataset.sceneState = 'ready';
                    resize();
                    sync();
                });
                window.addEventListener('pagehide', event => {
                    if (event.persisted) { active = false; sync(); return; }
                    disposed = true;
                    cancelAnimationFrame(frame);
                    sizes.disconnect();
                    visibility.disconnect();
                    theme.disconnect();
                    primary.geometry.dispose();
                    primary.material.dispose();
                    secondary.geometry.dispose();
                    secondary.material.dispose();
                    particles.dispose();
                    particleMaterial.dispose();
                    renderer.dispose();
                });
                window.addEventListener('pageshow', event => {
                    if (event.persisted) { active = true; sync(); }
                });

                resize();
                sync();
            } catch {
                host.dataset.sceneState = 'fallback';
                host.dataset.motion = 'idle';
                if (toggle) toggle.hidden = true;
            }
        };

        if (reduced.matches || saveData) {
            setStaticReducedState();
            reduced.addEventListener('change', () => {
                if (!reduced.matches && !bootStarted) bootScene();
            });
        } else {
            const scheduleBoot = () => {
                if ('requestIdleCallback' in window) requestIdleCallback(() => bootScene(), { timeout: 180 });
                else setTimeout(bootScene, 40);
            };
            const bootObserver = new IntersectionObserver(entries => {
                if (entries[0].isIntersecting) {
                    bootObserver.disconnect();
                    scheduleBoot();
                }
            }, { rootMargin: '120px' });
            bootObserver.observe(hero);
        }
    }
}

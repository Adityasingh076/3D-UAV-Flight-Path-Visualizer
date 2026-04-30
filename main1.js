let scene, camera, renderer, uav;
let path = [], orientation = [], pointIndex = 0, trajectoryLine;
let isReady = false;
let infoPanel;

// Setup scene
scene = new THREE.Scene();
camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
document.body.appendChild(renderer.domElement);

// Lighting
scene.add(new THREE.AmbientLight(0xffffff, 0.6));
const light = new THREE.DirectionalLight(0xffffff, 0.8);
light.position.set(5, 5, 5);
scene.add(light);

// UAV model
uav = new THREE.Group();
const body = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 5, 16), new THREE.MeshStandardMaterial({ color: 0x5555ff }));
body.rotation.z = Math.PI / 2;
uav.add(body);
const dish = new THREE.Mesh(new THREE.SphereGeometry(1.5, 16, 16), new THREE.MeshStandardMaterial({ color: 0xffaa00 }));
dish.position.set(3, 0, 0);
uav.add(dish);

// Axes helper
const axesHelper = new THREE.AxesHelper(5);
uav.add(axesHelper);
scene.add(uav);

// Info panel
infoPanel = document.createElement("div");
infoPanel.style.position = "absolute";
infoPanel.style.top = "10px";
infoPanel.style.left = "10px";
infoPanel.style.padding = "10px 14px";
infoPanel.style.background = "rgba(0, 0, 0, 0.6)";
infoPanel.style.color = "#00ffcc";
infoPanel.style.fontFamily = "monospace";
infoPanel.style.fontSize = "14px";
infoPanel.style.borderRadius = "6px";
infoPanel.style.zIndex = "2";
document.body.appendChild(infoPanel);

// Convert lat/lon/alt to 3D vector
function convertLatLonAltToVector3(lat, lon, alt) {
    const scale = 1000;
    return new THREE.Vector3(
        (lon - 77.0) * scale,
        (lat - 28.0) * scale,
        alt * 0.5
    );
}

// Animate
function animate() {
    requestAnimationFrame(animate);
    if (!isReady || path.length < 2) return;

    const target = path[pointIndex];
    const rot = orientation[pointIndex];
    const prevPos = uav.position.clone();

    // Move position
    uav.position.lerp(target, 0.05);

    // Orientation (pitch, yaw, roll → 'XYZ')
    const euler = new THREE.Euler(rot.roll, rot.pitch, rot.yaw, 'XYZ');
    const quaternion = new THREE.Quaternion().setFromEuler(euler);
    uav.quaternion.slerp(quaternion, 0.1);

    // Camera follow
    const offset = new THREE.Vector3(-20, 10, 20).applyQuaternion(uav.quaternion);
    camera.position.copy(uav.position.clone().add(offset));
    camera.lookAt(uav.position);

    // Update trail
    const positions = trajectoryLine.geometry.attributes.position.array;
    positions[pointIndex * 3 + 0] = uav.position.x;
    positions[pointIndex * 3 + 1] = uav.position.y;
    positions[pointIndex * 3 + 2] = uav.position.z;
    trajectoryLine.geometry.setDrawRange(0, pointIndex + 1);
    trajectoryLine.geometry.attributes.position.needsUpdate = true;

    // Speed & Alt
    const distance = uav.position.distanceTo(prevPos);
    const speed = (distance * 20).toFixed(2); // pseudo-speed
    const altitude = (uav.position.z / 0.5).toFixed(2);

    // Convert back to lat/lon
    const currentLat = (uav.position.y / 1000 + 28.0).toFixed(6);
    const currentLon = (uav.position.x / 1000 + 77.0).toFixed(6);
    const currentOrientation = orientation[pointIndex] || { pitch: 0, yaw: 0, roll: 0 };

    // Info panel update
    infoPanel.innerHTML = `
📡 <b>UAV STATUS</b><br>
---------------------------<br>
📍 Point Index: ${pointIndex + 1} / ${path.length}<br>
🗺️ Lat: ${currentLat}<br>
🗺️ Lon: ${currentLon}<br>
🛗 Altitude: ${altitude} m<br>
🎯 Pitch: ${(currentOrientation.pitch * 180 / Math.PI).toFixed(2)}°<br>
🎯 Yaw: ${(currentOrientation.yaw * 180 / Math.PI).toFixed(2)}°<br>
🎯 Roll: ${(currentOrientation.roll * 180 / Math.PI).toFixed(2)}°<br>
💨 Speed: ${speed} m/s
`;

    if (uav.position.distanceTo(target) < 2) {
        pointIndex = (pointIndex + 1) % path.length;
    }

    renderer.render(scene, camera);
}
animate();

// Load CSV
document.getElementById("csvFile").addEventListener("change", function (e) {
    const file = e.target.files[0];
    if (!file) return;

    Papa.parse(file, {
        header: true,
        skipEmptyLines: true,
        complete: function (results) {
            const data = results.data;
            path = [];
            orientation = [];

            for (let row of data) {
                const lat = parseFloat(row.lat);
                const lon = parseFloat(row.lon);
                const alt = parseFloat(row.alt);
                const roll = parseFloat(row.roll);
                const pitch = parseFloat(row.pitch);
                const yaw = parseFloat(row.yaw);
                if ([lat, lon, alt, roll, pitch, yaw].some(isNaN)) continue;

                path.push(convertLatLonAltToVector3(lat, lon, alt));
                orientation.push({
                    roll: roll * (Math.PI / 180),
                    pitch: pitch * (Math.PI / 180),
                    yaw: yaw * (Math.PI / 180)
                });
            }

            if (path.length === 0) {
                console.error("No valid points found in CSV.");
                return;
            }

            uav.position.copy(path[0]);

            // Create trail line
            const trailGeometry = new THREE.BufferGeometry();
            const trailPositions = new Float32Array(path.length * 3);
            trailGeometry.setAttribute('position', new THREE.BufferAttribute(trailPositions, 3));
            const trailMaterial = new THREE.LineBasicMaterial({ color: 0x00ff00 });
            trajectoryLine = new THREE.Line(trailGeometry, trailMaterial);
            scene.add(trajectoryLine);

            isReady = true;
        }
    });
});

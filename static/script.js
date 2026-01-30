document.addEventListener('DOMContentLoaded', () => {
    // --- Translation Logic ---
    const translateBtn = document.getElementById('translateBtn');
    const englishInput = document.getElementById('englishInput');
    const translationResult = document.getElementById('translationResult');

    translateBtn.addEventListener('click', async () => {
        const text = englishInput.value;
        if (!text) return;

        try {
            const response = await fetch('/translate', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ text: text }),
            });

            const data = await response.json();
            translationResult.textContent = data.translation;
        } catch (error) {
            console.error('Error:', error);
            translationResult.textContent = 'Error translating.';
            translationResult.style.color = 'red';
        }
    });

    // --- Quaternion Class ---
    class Quaternion {
        constructor(x = 0, y = 0, z = 0, w = 1) {
            this.x = x; this.y = y; this.z = z; this.w = w;
        }

        multiply(q) {
            return new Quaternion(
                this.w * q.x + this.x * q.w + this.y * q.z - this.z * q.y,
                this.w * q.y - this.x * q.z + this.y * q.w + this.z * q.x,
                this.w * q.z + this.x * q.y - this.y * q.x + this.z * q.w,
                this.w * q.w - this.x * q.x - this.y * q.y - this.z * q.z
            );
        }

        normalize() {
            const len = Math.sqrt(this.x ** 2 + this.y ** 2 + this.z ** 2 + this.w ** 2);
            if (len === 0) return new Quaternion(0, 0, 0, 1);
            return new Quaternion(this.x / len, this.y / len, this.z / len, this.w / len);
        }

        static fromAxisAngle(axis, angleRad) {
            const halfAngle = angleRad / 2;
            const s = Math.sin(halfAngle);
            return new Quaternion(axis.x * s, axis.y * s, axis.z * s, Math.cos(halfAngle));
        }

        toMatrix3D() {
            const x = this.x, y = this.y, z = this.z, w = this.w;
            const x2 = x + x, y2 = y + y, z2 = z + z;
            const xx = x * x2, xy = x * y2, xz = x * z2;
            const yy = y * y2, yz = y * z2, zz = z * z2;
            const wx = w * x2, wy = w * y2, wz = w * z2;

            return [
                1 - (yy + zz), xy + wz, xz - wy, 0,
                xy - wz, 1 - (xx + zz), yz + wx, 0,
                xz + wy, yz - wx, 1 - (xx + yy), 0,
                0, 0, 0, 1
            ];
        }
    }

    // --- Cube Logic ---
    const cube = document.querySelector('.cube');
    let isDragging = false;
    let lastMouseX = 0;
    let lastMouseY = 0;

    // Rotation state
    let currentQ = new Quaternion();
    // Initialize with some rotation if needed, e.g. approx 30 degs X, -30 degs Y:
    // For now simple identity is fine, or we can chain some fromAxisAngle.
    const startQX = Quaternion.fromAxisAngle({ x: 1, y: 0, z: 0 }, -30 * Math.PI / 180);
    const startQY = Quaternion.fromAxisAngle({ x: 0, y: 1, z: 0 }, 30 * Math.PI / 180);
    currentQ = startQX.multiply(startQY).normalize();

    // Momentum
    let velX = 0; // Angular velocity around World Y (screen horizontal)
    let velY = 0; // Angular velocity around World X (screen vertical)
    const FRICTION = 0.95;

    document.addEventListener('mousedown', (e) => {
        if (e.target.closest('.scene')) {
            isDragging = true;
            lastMouseX = e.clientX;
            lastMouseY = e.clientY;
            velX = 0;
            velY = 0;
        }
    });

    document.addEventListener('mouseup', () => isDragging = false);

    document.addEventListener('mousemove', (e) => {
        if (!isDragging) return;
        e.preventDefault();

        const deltaX = e.clientX - lastMouseX;
        const deltaY = e.clientY - lastMouseY;

        lastMouseX = e.clientX;
        lastMouseY = e.clientY;

        // Apply rotation
        // Dragging X (left/right) -> rotate around Y axis
        // Dragging Y (up/down) -> rotate around X axis (inverted for natural feel)

        applyRotation(deltaX, deltaY);

        velX = deltaX;
        velY = deltaY;
    });

    function applyRotation(dx, dy) {
        const sensitivity = 0.5 * (Math.PI / 180); // Radians per pixel

        // World Axis Y rotation from mouse X movement
        const qY = Quaternion.fromAxisAngle({ x: 0, y: 1, z: 0 }, dx * sensitivity);
        // World Axis X rotation from mouse Y movement (negative for natural drag)
        const qX = Quaternion.fromAxisAngle({ x: 1, y: 0, z: 0 }, -dy * sensitivity);

        // Apply world rotations: qNew = qRot * qOld
        // Order matters. 
        currentQ = qY.multiply(currentQ);
        currentQ = qX.multiply(currentQ);
        currentQ = currentQ.normalize();

        updateCubeTransform();
    }

    function updateCubeTransform() {
        const m = currentQ.toMatrix3D();
        // matrix3d(a1, b1, c1, d1, a2, b2, c2, d2, a3, b3, c3, d3, a4, b4, c4, d4)
        // CSS expects column-major order? No, matrix3d is column-major.
        // My toMatrix3D returns row-major or column-major logic?
        // Standard math: 
        // [ 1-2yy-2zz  2xy-2wz ... ]
        // CSS matrix3d takes values in column-major order: m11, m12, m13, m14, m21 ...
        // Let's ensure the array maps correctly. 
        // My implementation above generates a standard rotation matrix.
        // Checking commonly used JS quaternion libs... often they match.
        // Let's try direct map first. if weird, transpose.
        // Wait, standard glMatrix is column major.
        // The implementation:
        // [ 0 4 8 12 ]
        // [ 1 5 9 13 ] ...

        // My toMatrix3D constructed logically:
        // R[0] = 1 - ... (m11)
        // R[1] = xy + wz (m12 or m21?) -> Standard math M[0][1] = 2(xy-wz).
        // Let's stick to a proven snippet.

        // Re-checking standard math.
        // m00 = 1 - 2(y^2 + z^2)
        // m01 = 2(xy - zw)
        // m02 = 2(xz + yw)

        // CSS matrix3d(m11, m12, m13, m14, m21, ...)
        // is Column-Major:
        // a1, b1, c1, d1 -> m11, m21, m31, m41
        // So I need to supply Transposed Matrix if my math is Row-Major.

        // Let's rely on CSS transform translateZ for depth.
        // So: translateZ(-100px) MATRIX3D

        // Transposed version of standard rotation matrix:
        // COL 1: [ m00, m10, m20, 0 ]
        // COL 2: [ m01, m11, m21, 0 ] ...

        const x = currentQ.x, y = currentQ.y, z = currentQ.z, w = currentQ.w;
        const x2 = x + x, y2 = y + y, z2 = z + z;
        const xx = x * x2, xy = x * y2, xz = x * z2;
        const yy = y * y2, yz = y * z2, zz = z * z2;
        const wx = w * x2, wy = w * y2, wz = w * z2;

        const m00 = 1 - (yy + zz); const m01 = xy + wz; const m02 = xz - wy;
        const m10 = xy - wz; const m11 = 1 - (xx + zz); const m12 = yz + wx;
        const m20 = xz + wy; const m21 = yz - wx; const m22 = 1 - (xx + yy);

        // Column Major for CSS
        const matrixStr = [
            m00, m10, m20, 0,
            m01, m11, m21, 0,
            m02, m12, m22, 0,
            0, 0, 0, 1
        ].join(',');

        cube.style.transform = `translateZ(-100px) matrix3d(${matrixStr})`;
    }

    // --- Physics Engine ---
    const ball = document.querySelector('.ball');
    let ballPos = { x: 0, y: 0, z: 0 };
    let ballVel = { x: 0, y: 0, z: 0 };
    const GRAVITY = 0.5;
    const BOUNDS = 80;
    const BALL_FRICTION = 0.99;
    const BALL_BOUNCE = 0.7;

    function updatePhysics() {
        // --- Cube Momentum ---
        if (!isDragging) {
            if (Math.abs(velX) > 0.01 || Math.abs(velY) > 0.01) {
                applyRotation(velX, velY);
                velX *= FRICTION;
                velY *= FRICTION;
            }
        }

        // --- Ball Gravity ---
        // Get gravity vector in local space.
        // World Gravity is (0, 1, 0) * G (down).
        // Local Gravity = Inverse(RotationMatrix) * WorldGravity.
        // Inverse of Rotation Matrix = Transpose of Rotation Matrix.
        // World G is column vector [0, G, 0].
        // Local G = [m00 m10 m20]   [0]   [ m10 * G ]
        //           [m01 m11 m21] * [G] = [ m11 * G ]
        //           [m02 m12 m22]   [0]   [ m12 * G ]

        // Wait, currentQ.toMatrix3D generates R. 
        // My `updateCubeTransform` used Transposed(R) for CSS.
        // m10, m11, m12 in my constants map to:
        // m10 = xy - wz
        // m11 = 1 - (xx + zz)
        // m12 = yz + wx

        const x = currentQ.x, y = currentQ.y, z = currentQ.z, w = currentQ.w;
        const x2 = x + x, y2 = y + y, z2 = z + z;
        const xx = x * x2, xy = x * y2, xz = x * z2;
        const yy = y * y2, yz = y * z2, zz = z * z2;
        const wx = w * x2, wy = w * y2, wz = w * z2;

        // We need the Inverse Rotation applied to (0, 1, 0).
        // Inverse Q = (-x, -y, -z, w) (conjugate for unit quat).
        // Let's use Conjugate Q to rotate Vector (0, 1, 0).
        // Or just pull the 'Up' vector from the matrix rows.
        // Row 2 of R (Row-Major) corresponds to the local Y axis turned into World.
        // Actually, we want World Y turned into Local.
        // That is Column 2 of R (Row-Major), or Row 2 of R-Transpose.

        // Let's just use the Conjugate approach, it's cleaner to read.
        // q* = (-x, -y, -z, w)
        // v = (0, 1, 0)
        // v' = q* v q

        // Hand-coded q* v q for v=(0,1,0):
        // q_inv = new Quaternion(-x, -y, -z, w);
        // rotated = q_inv.multiply(new Quaternion(0, 1, 0, 0)).multiply(q_inv.inverse()? No, q).
        // Wait, v' = q_inv * v * q

        // Actually, simpler:
        // Local X axis in World = Column 0 of Matrix
        // Local Y axis in World = Column 1 of Matrix
        // Local Z axis in World = Column 2 of Matrix
        // We want World Y in Local.
        // That is (R^-1) * Y_world.
        // R^-1 = R_transpose.
        // R_transpose * [0, 1, 0]T = Column 1 of R_transpose = Row 1 of R.
        // Row 1 of R (Row-Major) is [m10, m11, m12].
        // m10 = 2(xy - wz)
        // m11 = 1 - 2(x^2 + z^2)
        // m12 = 2(yz + wx)

        const gx = GRAVITY * 2 * (xy - wz);
        const gy = GRAVITY * (1 - 2 * (xx + zz));
        const gz = GRAVITY * 2 * (yz + wx);

        ballVel.x += gx;
        ballVel.y += gy;
        ballVel.z += gz;

        // Friction
        ballVel.x *= BALL_FRICTION;
        ballVel.y *= BALL_FRICTION;
        ballVel.z *= BALL_FRICTION;

        // Update
        ballPos.x += ballVel.x;
        ballPos.y += ballVel.y;
        ballPos.z += ballVel.z;

        // Collision
        if (ballPos.x > BOUNDS) { ballPos.x = BOUNDS; ballVel.x *= -BALL_BOUNCE; }
        if (ballPos.x < -BOUNDS) { ballPos.x = -BOUNDS; ballVel.x *= -BALL_BOUNCE; }
        if (ballPos.y > BOUNDS) { ballPos.y = BOUNDS; ballVel.y *= -BALL_BOUNCE; }
        if (ballPos.y < -BOUNDS) { ballPos.y = -BOUNDS; ballVel.y *= -BALL_BOUNCE; }
        if (ballPos.z > BOUNDS) { ballPos.z = BOUNDS; ballVel.z *= -BALL_BOUNCE; }
        if (ballPos.z < -BOUNDS) { ballPos.z = -BOUNDS; ballVel.z *= -BALL_BOUNCE; }

        // Render Ball
        // Billboarding: Apply Inverse Rotation of Cube to Ball.
        // So we apply the Inverse Matrix (matrix3d with R_transpose).
        // Or simpler, just apply the conjugate quaternion rotation inverse.
        // CSS matrix3d(m00, m10, m20, 0, m01...).
        // Inverse matrix is Transpose.
        // So we swap m01/m10, m02/m20, m12/m21.

        // Matrix R (Row Major):
        // m00 m01 m02
        // m10 m11 m12
        // m20 m21 m22

        // Inverse (Transpose):
        // m00 m10 m20
        // m01 m11 m21
        // m02 m12 m22

        // CSS expects Column Major of the INVERSE.
        // COL 1: m00, m01, m02
        // COL 2: m10, m11, m12
        // This is exactly just the Row Major mapping of R!
        // [ m00, m01, m02, 0, m10, m11, m12, 0 ... ]

        const m00_i = m00; const m01_i = m10; const m02_i = m20; // These are R elements
        // Wait, confusion.
        // We want to render the ball with rotation R^-1.
        // R^-1 in CSS Matrix3D format.
        // CSS Matrix3D format of R^-1 = Column Major of R^-1.
        // Column Major of R^-1 = Column Major of R_transpose = Row Major of R.
        // Row Major of R = [m00, m01, m02, 0, m10, m11, m12, 0 ...]

        const invMatrixStr = [
            m00, m01, m02, 0,
            m10, m11, m12, 0,
            m20, m12, m22, 0,
            // Wait, m12 repeated above? m20, m21, m22.
            // m00 m01 m02
            // m10 m11 m12
            // m20 m21 m22
        ].join(',');

        // Let's use the explicit computed values to avoid typo
        const invMatrix = [
            1 - (yy + zz), xy - wz, xz + wy, 0,
            xy + wz, 1 - (xx + zz), yz - wx, 0,
            xz - wy, yz + wx, 1 - (xx + yy), 0,
            0, 0, 0, 1
        ].join(',');

        ball.style.transform = `translate3d(${ballPos.x}px, ${ballPos.y}px, ${ballPos.z}px) matrix3d(${invMatrix})`;

        requestAnimationFrame(updatePhysics);
    }

    // Initial Render
    updateCubeTransform();
    requestAnimationFrame(updatePhysics);
});

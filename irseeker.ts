/**
 * Blocks for the Building Block Robotics IR Seeker, read over I2C.
 *
 * Two reply formats are supported, detected automatically:
 *
 * FULL FRAME (2026 beta firmware, register 0x02), 16 bytes:
 *   bytes 0..11   raw pulse count for sensors 1..12 (0..255)
 *   byte  12      best sensor, 1..12 (0 = no ball)
 *   byte  13      strength, 0..100 (bigger = closer)
 *   bytes 14..15  bearing, little-endian uint16, 0..359 degrees, 361 = no ball
 *
 * BASIC (older firmware): 2 real bytes, the rest of the read is 0xFF padding.
 *   byte 0  best sensor, 1..12 (0 = no ball)
 *   byte 1  signal strength, bigger = closer
 * The bearing is then worked out from the best sensor (30 degrees per sensor).
 *
 * The direction blocks average the last few bearings (so a ball sitting between two
 * sensors does not make the direction jump around) and add an adjustable "front" offset.
 */
//% weight=90 color=#E8602C icon="\uf192" block="IR Seeker"
//% groups='["Ball", "Advanced"]'
namespace irSeeker {
    const I2C_ADDR = 0x08 // 7-bit (the Arduino example uses 0x10 / 2)
    const REG_ALL = 0x02
    const SENSOR_COUNT = 12
    const FRAME_LEN = SENSOR_COUNT + 4
    const ANGLE_NONE = 361
    const DEGREES_PER_SENSOR = 30 // used only for the basic reply
    const CACHE_MS = 10 // reuse a frame for this long so one loop sees consistent values
    let smoothCount = 3 // number of recent bearings averaged (1 = no smoothing)

    let frame: Buffer = null
    let fullFrame = false
    let lastRead = -1000
    let modeSet = false
    let connectedOk = false
    let failCount = 0
    let history: number[] = []
    let frontOffset = 0
    let closeStrength = -1 // -1 = use the default for the firmware in use
    let closeState = false

    // An empty bus reads all 0 (or all 255); anything else is treated as a real reply.
    function frameIsValid(buf: Buffer): boolean {
        let allZero = true
        let allFF = true
        for (let i = 0; i < buf.length; i++) {
            const b = buf.getUint8(i)
            if (b != 0) allZero = false
            if (b != 255) allFF = false
        }
        return !allZero && !allFF
    }

    // Full-frame replies fill bytes 2..15 with data; basic replies leave them at 0xFF.
    function isFullFrame(buf: Buffer): boolean {
        for (let i = 2; i < buf.length; i++) {
            if (buf.getUint8(i) != 255) return true
        }
        return false
    }

    // Bearing in the latest reply, 0..359, or ANGLE_NONE.
    function instantAngle(): number {
        const best = frame.getUint8(fullFrame ? SENSOR_COUNT : 0)
        if (best < 1 || best > SENSOR_COUNT) return ANGLE_NONE
        if (fullFrame) {
            const a = frame.getNumber(NumberFormat.UInt16LE, SENSOR_COUNT + 2)
            return a <= 359 ? a : ANGLE_NONE
        }
        return (best % SENSOR_COUNT) * DEGREES_PER_SENSOR // sensor 12 = 0, sensor 1 = 30, sensor 3 = 90
    }

    // Keep the last few bearings; forget them all when the ball is lost.
    function recordAngle(a: number): void {
        if (a == ANGLE_NONE) {
            history = []
            return
        }
        history.push(a)
        while (history.length > smoothCount) history.shift()
    }

    // Average of the recent bearings, treating them as angles on a circle (so 350 and 10 give 0).
    function smoothedAngle(): number {
        let s = 0
        let c = 0
        for (const a of history) {
            const r = a * Math.PI / 180
            s += Math.sin(r)
            c += Math.cos(r)
        }
        let deg = Math.round(Math.atan2(s, c) * 180 / Math.PI)
        if (deg < 0) deg += 360
        return deg % 360
    }

    // Read a fresh reply if the cached one is old. Sets connectedOk.
    function refresh(): void {
        const now = input.runningTime()
        if (frame && connectedOk && now - lastRead < CACHE_MS) return
        lastRead = now

        // Ask for the full frame once. Units without it ignore this and keep sending basic replies.
        if (!modeSet) {
            pins.i2cWriteNumber(I2C_ADDR, REG_ALL, NumberFormat.UInt8BE)
            modeSet = true
            basic.pause(50) // give the seeker time to switch registers
        }

        const buf = pins.i2cReadBuffer(I2C_ADDR, FRAME_LEN)
        if (buf.length == FRAME_LEN && frameIsValid(buf)) {
            frame = buf
            fullFrame = isFullFrame(buf)
            connectedOk = true
            failCount = 0
            recordAngle(instantAngle())
        } else {
            connectedOk = false
            history = []
            failCount++
            if (failCount >= 10) {
                modeSet = false // re-send the mode after a run of failures (e.g. a reset)
                failCount = 0
            }
        }
    }

    // Best sensor 1..12, or 0 if none (or if the byte is not a sensor number).
    function bestSensorNumber(): number {
        refresh()
        if (!connectedOk) return 0
        const n = frame.getUint8(fullFrame ? SENSOR_COUNT : 0)
        return n >= 1 && n <= SENSOR_COUNT ? n : 0
    }

    // Smoothed bearing plus the front offset, 0..359, or ANGLE_NONE.
    function rawAngle(): number {
        refresh()
        if (!connectedOk || history.length == 0) return ANGLE_NONE
        return (smoothedAngle() + frontOffset) % 360
    }

    /**
     * True when the IR Seeker is answering over I2C.
     */
    //% blockId=irseeker_connected
    //% block="IR seeker connected"
    //% group="Ball" weight=100
    export function connected(): boolean {
        refresh()
        return connectedOk
    }

    /**
     * True when the seeker can see the ball.
     */
    //% blockId=irseeker_visible
    //% block="IR ball visible"
    //% group="Ball" weight=95
    export function ballVisible(): boolean {
        return rawAngle() != ANGLE_NONE
    }

    /**
     * Direction of the ball in degrees, 0 to 359. Returns -1 if no ball is seen.
     * This averages the last few readings so it is steadier than the raw value.
     */
    //% blockId=irseeker_direction
    //% block="IR ball direction (0 to 359)"
    //% group="Ball" weight=90
    export function ballDirection(): number {
        const a = rawAngle()
        return a == ANGLE_NONE ? -1 : a
    }

    /**
     * Direction of the ball from -180 to 180, measured from the front mark.
     * Returns 0 if no ball is seen, so check "IR ball visible" first.
     */
    //% blockId=irseeker_signed_direction
    //% block="IR ball direction (-180 to 180)"
    //% group="Ball" weight=85
    export function ballDirectionSigned(): number {
        const a = rawAngle()
        if (a == ANGLE_NONE) return 0
        return a > 180 ? a - 360 : a
    }

    /**
     * How strong the ball signal is. Bigger means closer. Returns 0 if no ball is seen.
     */
    //% blockId=irseeker_strength
    //% block="IR ball strength"
    //% group="Ball" weight=80
    export function ballStrength(): number {
        if (bestSensorNumber() == 0) return 0
        return frame.getUint8(fullFrame ? SENSOR_COUNT + 1 : 1)
    }

    /**
     * True when the ball is close to the robot. The direction is least reliable at this range,
     * so a simple robot can just drive straight ahead while this is true.
     * It switches on at the close strength and off a few points below it, so it does not flicker.
     */
    //% blockId=irseeker_is_close
    //% block="IR ball is close"
    //% group="Ball" weight=82
    export function ballIsClose(): boolean {
        const s = ballStrength() // also refreshes the reading
        if (s == 0) {
            closeState = false
            return false
        }
        // Starting values: about 37 for the basic reply (it reads about 40 at 5 cm and 30 at 30 cm)
        // and 58 for the full frame (about 63 at 5 cm and 50 at 30 cm). Adjust with the block below.
        const on = closeStrength >= 0 ? closeStrength : (fullFrame ? 58 : 37)
        if (closeState) {
            if (s < on - 3) closeState = false
        } else if (s >= on) {
            closeState = true
        }
        return closeState
    }

    /**
     * Change how strong the signal must be before "IR ball is close" is true.
     * Use the "IR ball strength" block to see the numbers at the distance you want.
     * @param strength strength at which the ball counts as close, eg: 37
     */
    //% blockId=irseeker_set_close
    //% block="IR set close strength to %strength"
    //% strength.min=1 strength.max=100 strength.defl=37
    //% group="Advanced" weight=72
    export function setCloseStrength(strength: number): void {
        closeStrength = Math.constrain(Math.round(strength), 1, 100)
    }

    /**
     * Treat the ball's current direction as straight ahead (0 degrees).
     * Hold the ball still in front of the robot for about a second, then run this block.
     */
    //% blockId=irseeker_calibrate_front
    //% block="IR set current ball direction as front"
    //% group="Advanced" weight=75
    export function calibrateFront(): void {
        refresh()
        if (!connectedOk || history.length == 0) return
        frontOffset = (360 - smoothedAngle()) % 360
    }

    /**
     * Turn all directions by a fixed number of degrees.
     * @param degrees amount added to every direction, eg: 0
     */
    //% blockId=irseeker_set_offset
    //% block="IR set front direction offset to %degrees degrees"
    //% degrees.min=-359 degrees.max=359 degrees.defl=0
    //% group="Advanced" weight=74
    export function setFrontOffset(degrees: number): void {
        frontOffset = ((Math.round(degrees) % 360) + 360) % 360
    }

    /**
     * How many recent readings the direction is averaged over.
     * 1 turns smoothing off (fastest response); bigger is steadier but slower to follow the ball.
     * @param readings number of readings to average, eg: 3
     */
    //% blockId=irseeker_set_smoothing
    //% block="IR average direction over %readings readings"
    //% readings.min=1 readings.max=10 readings.defl=3
    //% group="Advanced" weight=73
    export function setSmoothing(readings: number): void {
        smoothCount = Math.constrain(Math.round(readings), 1, 10)
    }

    /**
     * Which of the 12 sensors sees the ball best, 1 to 12. Returns 0 if no ball is seen.
     */
    //% blockId=irseeker_best_sensor
    //% block="IR best sensor number"
    //% group="Advanced" weight=70
    export function bestSensor(): number {
        return bestSensorNumber()
    }

    /**
     * Raw reading (0 to 255) from one of the 12 sensors.
     * Only available on units that send the full frame; otherwise returns 0.
     * @param sensor which sensor, 1 to 12
     */
    //% blockId=irseeker_sensor_reading
    //% block="IR sensor %sensor reading"
    //% sensor.min=1 sensor.max=12 sensor.defl=1
    //% group="Advanced" weight=65
    export function sensorReading(sensor: number): number {
        refresh()
        if (!connectedOk || !fullFrame) return 0
        sensor = Math.constrain(Math.round(sensor), 1, SENSOR_COUNT)
        return frame.getUint8(sensor - 1)
    }
}

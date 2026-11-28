/**
 * Blocks for the Building Block Robotics IR Seeker, read over I2C.
 *
 * The seeker must be in ADVANCED_MODE (DIP switch 2 up) so its I2C port is on.
 * Register 0x02 ("ALL") returns one 16-byte frame:
 *   bytes 0..11   raw pulse count for sensors 1..12 (0..255)
 *   byte  12      best sensor 1..12 (0 = no ball)
 *   byte  13      strength 0..100
 *   bytes 14..15  bearing, little-endian uint16, 0..359 degrees, 361 = no ball
 */
//% weight=90 color=#E8602C icon="\uf192" block="IR Seeker"
//% groups='["Ball", "Advanced"]'
namespace irSeeker {
    const I2C_ADDR = 0x08 // 7-bit (the Arduino example uses 0x10 / 2)
    const REG_ALL = 0x02
    const SENSOR_COUNT = 12
    const FRAME_LEN = SENSOR_COUNT + 4
    const ANGLE_NONE = 361
    const CACHE_MS = 15 // reuse a frame for this long so one loop sees consistent values

    let frame: Buffer = null
    let lastRead = -1000
    let modeSet = false
    let connectedOk = false
    let failCount = 0

    // A real frame is self-consistent: either (no ball) best sensor 0 and bearing 361,
    // or (ball) best sensor 1..12 and bearing 0..359. An unplugged bus reading all
    // zeros fails this test, so it is treated as "not connected".
    function frameIsValid(buf: Buffer): boolean {
        // An empty bus reads all 0 (or all 255); anything else is treated as a real frame.
        let allZero = true
        let allFF = true
        for (let i = 0; i < buf.length; i++) {
            const b = buf.getUint8(i)
            if (b != 0) allZero = false
            if (b != 255) allFF = false
        }
        return !allZero && !allFF
    }

    // Read a fresh frame if the cached one is old. Sets connectedOk.
    function refresh(): void {
        const now = input.runningTime()
        if (frame && connectedOk && now - lastRead < CACHE_MS) return
        lastRead = now

        // Select the ALL register once; the seeker remembers it until reset.
        if (!modeSet) {
            pins.i2cWriteNumber(I2C_ADDR, REG_ALL, NumberFormat.UInt8BE)
            modeSet = true
            basic.pause(50) // give the seeker time to switch registers
        }

        const buf = pins.i2cReadBuffer(I2C_ADDR, FRAME_LEN)
        if (buf.length == FRAME_LEN && frameIsValid(buf)) {
            frame = buf
            connectedOk = true
            failCount = 0
        } else {
            connectedOk = false
            failCount++
            if (failCount >= 10) {
                modeSet = false // re-send the mode after a run of failures (e.g. a reset)
                failCount = 0
            }
        }
    }

    function rawAngle(): number {
        refresh()
        if (!connectedOk) return ANGLE_NONE
        return frame.getNumber(NumberFormat.UInt16LE, SENSOR_COUNT + 2)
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
     */
    //% blockId=irseeker_direction
    //% block="IR ball direction (0 to 359)"
    //% group="Ball" weight=90
    export function ballDirection(): number {
        const a = rawAngle()
        return a == ANGLE_NONE ? -1 : a
    }

    /**
     * Direction of the ball from -180 (left) to 180 (right) relative to the 0 degree mark.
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
     * How strong the ball signal is, 0 to 100. Returns 0 if no ball is seen.
     */
    //% blockId=irseeker_strength
    //% block="IR ball strength (0 to 100)"
    //% group="Ball" weight=80
    export function ballStrength(): number {
        refresh()
        if (!connectedOk) return 0
        return frame.getUint8(SENSOR_COUNT + 1)
    }

    /**
     * Which of the 12 sensors sees the ball best, 1 to 12. Returns 0 if no ball is seen.
     */
    //% blockId=irseeker_best_sensor
    //% block="IR best sensor number"
    //% group="Advanced" weight=70
    export function bestSensor(): number {
        refresh()
        if (!connectedOk) return 0
        return frame.getUint8(SENSOR_COUNT)
    }

    /**
     * Raw reading (0 to 255) from one of the 12 sensors.
     * @param sensor which sensor, 1 to 12
     */
    //% blockId=irseeker_sensor_reading
    //% block="IR sensor %sensor reading"
    //% sensor.min=1 sensor.max=12 sensor.defl=1
    //% group="Advanced" weight=65
    export function sensorReading(sensor: number): number {
        refresh()
        if (!connectedOk) return 0
        sensor = Math.constrain(Math.round(sensor), 1, SENSOR_COUNT)
        return frame.getUint8(sensor - 1)
    }
}

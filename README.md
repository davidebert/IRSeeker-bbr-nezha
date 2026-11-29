# IR Seeker (Building Block Robotics) for micro:bit

Blocks for reading the Building Block Robotics IR Seeker over I2C. Designed for the Nezha Pro breakout board with a PlanetX breakout pin adapter.

## Setup

1. Set the seeker's **DIP switch 2 up** so the I2C port is enabled. Power-cycle the seeker after changing switches.
2. Wire the seeker to the Nezha Pro IIC port through the PlanetX adapter: GND (G), 3.3 V (V), SDA (S1), SCL (S2). Pull-ups are on the seeker board. If the seeker is not detected, swap SDA and SCL.
3. In MakeCode choose **Extensions**, paste this repository's URL, and import it.

## Blocks

| Block                                        | Returns                                                                                                   |
| -------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `IR seeker connected`                        | true if the seeker answers                                                                                |
| `IR ball visible`                            | true if a ball is seen                                                                                    |
| `IR ball direction (0 to 359)`               | bearing in degrees, -1 if no ball                                                                         |
| `IR ball direction (-180 to 180)`            | negative = left, positive = right, 0 if no ball                                                           |
| `IR ball strength`                           | signal strength, bigger = closer, 0 if no ball                                                            |
| `IR set current ball direction as front`     | hold the ball still in front of the robot for about a second, then run this once to make that direction 0 |
| `IR set front direction offset to [degrees]` | turns every direction by a fixed amount                                                                   |
| `IR best sensor number`                      | 1 to 12, 0 if no ball                                                                                     |
| `IR sensor [n] reading`                      | raw count 0 to 255 for sensor n (full-frame firmware only, else 0)                                        |

## Direction accuracy

* The direction blocks average the last five readings, so the value is steadier than the seeker's raw bearing.
* Very close to the seeker (around 5 cm) the sensors saturate and the seeker's own direction becomes unreliable. Use `IR ball strength` to tell when the ball is close, and rely on the direction when the ball is further away.

## Seeker firmware

The seeker can reply in two ways, and the extension detects which one automatically:

* **Basic reply** (2 bytes: best sensor and strength). The direction is worked out from the best sensor, so it moves in 30 degree steps, with sensor 12 as 0 degrees (sensor 1 is 30 degrees, sensor 3 is 90 degrees).
* **Full frame** (16 bytes, register 0x02, 2026 beta firmware). Gives the true bearing and the raw reading of every sensor.

## Example

```blocks
basic.forever(function () {
    if (irSeeker.ballVisible()) {
        basic.showNumber(irSeeker.ballDirection())
    } else {
        basic.showIcon(IconNames.No)
    }
})
```

## Supported targets

* for PXT/microbit

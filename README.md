# IR Seeker (Building Block Robotics) for micro:bit

Blocks for reading the Building Block Robotics IR Seeker over I2C. Designed for the Nezha Pro breakout board with a PlanetX breakout pin adapter.

## Setup

1. Set the seeker's **DIP switch 2 up** (ADVANCED_MODE) so the I2C port is enabled.
2. Wire the seeker to the Nezha Pro IIC port through the PlanetX adapter: GND, VCC, SDA, SCL. Pull-ups are on the seeker board.
3. In MakeCode choose **Extensions**, paste this repository's URL, and import it.

## Blocks

| Block | Returns |
|---|---|
| `IR seeker connected` | true if the seeker answers |
| `IR ball visible` | true if a ball is seen |
| `IR ball direction (0 to 359)` | bearing in degrees, -1 if no ball |
| `IR ball direction (-180 to 180)` | negative = left, positive = right, 0 if no ball |
| `IR ball strength (0 to 100)` | signal strength, 0 if no ball |
| `IR best sensor number` | 1 to 12, 0 if no ball |
| `IR sensor [n] reading` | raw count 0 to 255 for sensor n |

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

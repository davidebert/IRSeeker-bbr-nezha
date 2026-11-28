// Runs only when this repo is opened as a project (not when used as an extension).
// Open the serial console in MakeCode to see output.
basic.forever(function () {
    if (!irSeeker.connected()) {
        serial.writeLine("no response - check wiring and DIP switch 2")
        basic.showIcon(IconNames.No)
    } else if (irSeeker.ballVisible()) {
        serial.writeLine("sensor " + irSeeker.bestSensor() +
            " strength " + irSeeker.ballStrength() +
            " direction " + irSeeker.ballDirection())
        basic.showNumber(irSeeker.ballDirection())
    } else {
        serial.writeLine("no ball")
        basic.showIcon(IconNames.SmallDiamond)
    }
    basic.pause(100)
})

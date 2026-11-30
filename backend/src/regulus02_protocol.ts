import type { TelemetryData } from '@cansat/shared';
import { calculateCRC8 } from './wcpp_utils';

export function isRegulus02(packet: Buffer): boolean {
  return packet.length >= 5 && packet[2] === 0x52 && packet[3] === 2;
}

export function parseRegulus02Telemetry(packet: Buffer): TelemetryData | null {
  const gnssIncluded = packet[1] === 0x82;
  if (!isRegulus02(packet) || (gnssIncluded ? packet.length !== 127 : packet[1] !== 0x81 || packet.length !== 108)) return null;
  const data: TelemetryData = {
    time: packet.readUInt32LE(4)/1000,
    telemetrySequence: packet.readUInt16LE(8),
    state: packet.readUInt8(10),
    subState: packet.readUInt8(11),
    operationMode: packet.readUInt8(12),
    resetReason: packet.readUInt8(13),
    failsafeReason: packet.readUInt8(14),
    motorState: packet.readUInt8(15),
    separationStatus: packet.readUInt8(16),
    benchMode: Boolean(packet.readUInt8(17)),
    batteryWarning: Boolean(packet.readUInt8(18)),
    powerLocked: Boolean(packet.readUInt8(19)),
    powerRecoveryReady: Boolean(packet.readUInt8(20)),
    checkpointError: Boolean(packet.readUInt8(21)),
    bootCheckpointState: packet.readUInt8(22),
    lastLowState: packet.readUInt8(23),
    lastLowSubState: packet.readUInt8(24),
    lastLowMillivolts: packet.readUInt16LE(25),
    batteryVoltage: packet.readFloatLE(27),
    altitude: packet.readFloatLE(31),
    pressure: packet.readFloatLE(35),
    temperature: packet.readFloatLE(39),
    accelX: packet.readFloatLE(43),
    accelY: packet.readFloatLE(47),
    accelZ: packet.readFloatLE(51),
    gyroX: packet.readFloatLE(55),
    gyroY: packet.readFloatLE(59),
    gyroZ: packet.readFloatLE(63),
    magX: packet.readFloatLE(67),
    magY: packet.readFloatLE(71),
    magZ: packet.readFloatLE(75),
    heading: packet.readFloatLE(79),
    goalDistance: packet.readFloatLE(83),
    imuValid: Boolean(packet.readUInt8(87)),
    magValid: Boolean(packet.readUInt8(88)),
    baroValid: Boolean(packet.readUInt8(89)),
    goalConfigured: Boolean(packet.readUInt8(90)),
    goalLatitude: packet.readDoubleLE(91),
    goalLongitude: packet.readDoubleLE(99),
    firmwareVersion: 2, gnssIncluded,
    latitude: 0, longitude: 0, satellites: 0, gnssFix: false, gnssValid: false,
    quatW: 1, quatX: 0, quatY: 0, quatZ: 0, orientationX: 0, orientationY: 0, orientationZ: 0,
  };
  if (data.bootCheckpointState === 255) delete data.bootCheckpointState;
  if (!data.lastLowMillivolts) {
    delete data.lastLowState;
    delete data.lastLowSubState;
    delete data.lastLowMillivolts;
  }
  if (gnssIncluded) Object.assign(data, {
    latitude: packet.readDoubleLE(107),
    longitude: packet.readDoubleLE(115),
    satellites: packet.readUInt8(123),
    gnssValid: Boolean(packet.readUInt8(124)),
    gnssFix: Boolean(packet.readUInt8(125)),
  });
  return data;
}

export function parseRegulus02Receiver(packet: Buffer) {
  if (!isRegulus02(packet) || packet[1] !== 0x83 || packet.length !== 25) return null;
  return {
    resetReason: packet[4], latitude: packet.readDoubleLE(5), longitude: packet.readDoubleLE(13),
    satellites: packet[21], valid: Boolean(packet[22]), fix: Boolean(packet[23]), receivedAt: Date.now(),
  };
}

export function buildRegulus02Command(command: { action: number; goalLatitude?: number; goalLongitude?: number }): Buffer {
  if (!Number.isInteger(command.action) || command.action < 1 || command.action > 8) throw new Error('Invalid REGULUS02 action');
  const frame = Buffer.alloc(22);
  frame.set([frame.length, 1, 0x52, 2, command.action]);
  if (command.action === 6) {
    const { goalLatitude, goalLongitude } = command;
    if (goalLatitude === undefined || goalLongitude === undefined || !Number.isFinite(goalLatitude) ||
        !Number.isFinite(goalLongitude) || Math.abs(goalLatitude) > 90 || Math.abs(goalLongitude) > 180) throw new Error('Invalid goal coordinate');
    frame.writeDoubleLE(goalLatitude, 5);
    frame.writeDoubleLE(goalLongitude, 13);
  }
  frame[21] = calculateCRC8(frame, 21);
  return frame;
}

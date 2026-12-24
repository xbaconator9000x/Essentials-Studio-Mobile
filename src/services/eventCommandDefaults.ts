/**
 * Starting parameters for a newly added RMXP command. Every command with a
 * parameter editor needs a full set: editing an absent parameter is an error.
 */
export function getDefaultCommandParams(code: number): unknown[] {
  switch (code) {
    case 101: return [""];
    case 102: return [["Yes", "No"], 2];
    case 103: return [1, 1];
    case 104: return [2, 0];
    case 105: return [1];
    case 106: return [10];
    case 108: return [""];
    case 111: return [0, 1, 0];
    case 112: return [];
    case 113: return [];
    case 115: return [];
    case 116: return [];
    case 117: return [1];
    case 118: return ["label"];
    case 119: return ["label"];
    case 121: return [1, 1, 0];
    case 122: return [1, 1, 0, 0, 0];
    case 123: return ["A", 0];
    case 124: return [0, 0];
    case 125: return [0, 0, 0];
    case 126: return [1, 0, 0, 1];
    case 127: return [1, 0, 0, 1];
    case 128: return [1, 0, 0, 1];
    case 129: return [1, 0];
    case 131: return [""];
    case 132: case 133: return [{ __class: "RPG::AudioFile", name: "", volume: 100, pitch: 100 }];
    case 134: case 135: case 136: return [0];
    case 201: return [0, 1, 0, 0, 0, 0];
    case 202: return [0, 0, 0, 0, 0];
    case 203: return [2, 1, 4];
    case 204: return [0, "", 0];
    case 205: return [{ __class: "Tone", red: 0, green: 0, blue: 0, gray: 0 }, 20];
    case 206: return [255, 20];
    case 207: return [0, 1];
    case 208: return [0];
    case 209: return [0, { __class: "RPG::MoveRoute", repeat: false, skippable: false, list: [{ __class: "RPG::MoveCommand", code: 0, parameters: [] }] }];
    case 221: return [];
    case 222: return [""];
    case 223: return [{ __class: "Tone", red: 0, green: 0, blue: 0, gray: 0 }, 20];
    case 224: return [{ __class: "Color", red: 255, green: 255, blue: 255, alpha: 170 }, 5];
    case 225: return [5, 5, 20];
    case 231: return [1, "", 0, 0, 0, 0, 100, 100, 255, 0];
    case 232: return [1, 20, 0, 0, 0, 0, 100, 100, 255, 0];
    case 233: return [1, 5];
    case 234: return [1, { __class: "Tone", red: 0, green: 0, blue: 0, gray: 0 }, 20];
    case 235: return [1];
    case 236: return [0, 5, 20];
    case 241: case 245: case 249: case 250: return [{ __class: "RPG::AudioFile", name: "", volume: 80, pitch: 100 }];
    case 242: case 246: return [2];
    case 301: return [1, false, false];
    case 302: return [0, 1, 0];
    case 303: return [1, 8];
    case 311: return [1, 0, 0, 100, false];
    case 312: return [1, 0, 0, 50];
    case 313: return [1, 0, 1];
    case 314: return [0];
    case 315: return [1, 0, 0, 100];
    case 316: return [1, 0, 0, 1];
    case 317: return [1, 0, 0, 0, 10];
    case 318: return [1, 0, 1];
    case 319: return [1, 0, 0];
    case 320: return [1, ""];
    case 321: return [1, 1];
    case 322: return [1, "", 0, "", 0];
    case 331: return [0, 0, 0, 1, false];
    case 332: return [0, 0, 0, 1];
    case 333: return [0, 0, 1];
    case 334: return [0];
    case 335: return [0];
    case 336: return [0, 1];
    case 337: return [0, 0, 1];
    case 338: return [0, 0, 0, 1];
    case 339: return [0, 0, 0, 1, 0, 0];
    case 355: return [""];
    default:  return [];
  }
}

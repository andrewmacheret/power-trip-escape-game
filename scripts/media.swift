// Cuts web-sized media out of phone videos with AVFoundation (this Mac has no ffmpeg).
//   swift media.swift frame <video> <out.jpg> <seconds> <max-size>
//   swift media.swift video <video> <out.mp4> <start> <duration>
//   swift media.swift audio <video> <out.m4a> <start> <duration>
// Exports drop location and other personal metadata (AVMetadataItemFilter.forSharing).
import AVFoundation
import AppKit

let args = CommandLine.arguments
let mode = args[1]
let asset = AVURLAsset(url: URL(fileURLWithPath: args[2]))
let out = URL(fileURLWithPath: args[3])
try? FileManager.default.removeItem(at: out)

func seconds(_ s: String) -> CMTime { CMTime(seconds: Double(s)!, preferredTimescale: 600) }

switch mode {
case "frame":
  let gen = AVAssetImageGenerator(asset: asset)
  gen.appliesPreferredTrackTransform = true
  let size = Double(args[5])!
  gen.maximumSize = CGSize(width: size, height: size)
  gen.requestedTimeToleranceBefore = .zero
  gen.requestedTimeToleranceAfter = .zero
  let cg = try gen.copyCGImage(at: seconds(args[4]), actualTime: nil)
  let data = NSBitmapImageRep(cgImage: cg).representation(using: .jpeg, properties: [.compressionFactor: 0.72])!
  try data.write(to: out)
case "video", "audio":
  let preset = mode == "video" ? AVAssetExportPreset960x540 : AVAssetExportPresetAppleM4A
  let session = AVAssetExportSession(asset: asset, presetName: preset)!
  session.outputURL = out
  session.outputFileType = mode == "video" ? .mp4 : .m4a
  session.timeRange = CMTimeRange(start: seconds(args[4]), duration: seconds(args[5]))
  session.metadataItemFilter = .forSharing()
  session.metadata = []
  session.shouldOptimizeForNetworkUse = true
  let done = DispatchSemaphore(value: 0)
  session.exportAsynchronously { done.signal() }
  done.wait()
  if session.status != .completed {
    FileHandle.standardError.write("export failed: \(String(describing: session.error))\n".data(using: .utf8)!)
    exit(1)
  }
default:
  FileHandle.standardError.write("unknown mode \(mode)\n".data(using: .utf8)!)
  exit(1)
}

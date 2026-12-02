import test from 'node:test';
import { readFileSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

test('native Lock Screen summary uses the current leg and accepts older activity payloads', { skip: process.platform !== 'darwin' }, () => {
  const native = readFileSync(new URL('../native-navigation/FreightIQNavigation.swift', import.meta.url), 'utf8');
  const method = native.slice(native.indexOf('  private func updateLiveActivity('), native.indexOf('  private func clearTurnNotification(')).replace('private func', 'func');
  const attributes = readFileSync(new URL('../native-navigation/NavigationActivityAttributes.swift', import.meta.url), 'utf8').replace('import ActivityKit', '').replace(': ActivityAttributes', '');
  const folder = mkdtempSync(join(tmpdir(), 'fiq-lock-summary-'));
  try {
    writeFileSync(join(folder, 'Checks.swift'), `import Foundation
${attributes}
struct Direction { var rawValue: String }
struct Primary { var maneuverDirection: Direction?; var text: String? }
struct Instruction { var primaryInstruction: Primary }
struct Step { var instructionsDisplayedAlongStep: [Instruction]? }
struct StepProgress { var distanceRemaining: Double }
struct Leg { var currentStep: Step; var currentStepProgress: StepProgress; var durationRemaining: Double; var distanceRemaining: Double }
struct RouteProgress { var currentLegProgress: Leg }
final class Recorder { var state: NavigationActivityAttributes.ContentState?; func update(_ state: NavigationActivityAttributes.ContentState) { self.state = state } }
final class Controller {
 let liveActivity = Recorder()
 func abbreviatedRoadText(_ text: String) -> String { text }
 ${method}
}
let old = try JSONDecoder().decode(NavigationActivityAttributes.ContentState.self, from: Data(#"{"instruction":"Main St","arrow":"arrow.up","distance":"1 mi","eta":null}"#.utf8))
precondition(old.remainingTime == nil && old.remainingDistance == nil)
let controller = Controller()
var leg = Leg(currentStep: Step(instructionsDisplayedAlongStep: [Instruction(primaryInstruction: Primary(maneuverDirection: Direction(rawValue: "right"), text: "Main St"))]), currentStepProgress: StepProgress(distanceRemaining: 1609.344), durationRemaining: 3661, distanceRemaining: 32186.88)
controller.updateLiveActivity(RouteProgress(currentLegProgress: leg))
precondition(controller.liveActivity.state?.distance == "1.0 mi")
precondition(controller.liveActivity.state?.remainingDistance == "20.0 mi")
precondition(controller.liveActivity.state?.remainingTime == "1h 2m")
precondition(controller.liveActivity.state?.arrow == "arrow.turn.up.right")
leg.durationRemaining = .nan; leg.distanceRemaining = -.infinity
controller.updateLiveActivity(RouteProgress(currentLegProgress: leg))
precondition(controller.liveActivity.state?.eta == nil && controller.liveActivity.state?.remainingTime == nil && controller.liveActivity.state?.remainingDistance == nil)
leg.durationRemaining = 0; leg.distanceRemaining = 0
controller.updateLiveActivity(RouteProgress(currentLegProgress: leg))
precondition(controller.liveActivity.state?.remainingTime == "1 min")
print("Lock Screen summary checks passed")
`);
    execFileSync('xcrun', ['swiftc', '-swift-version', '5', join(folder, 'Checks.swift'), '-o', join(folder, 'checks')]);
    execFileSync(join(folder, 'checks'));
  } finally { rmSync(folder, { recursive: true, force: true }); }
});

// RoutAN kilit ekranı kartı (Live Activity) ve Dynamic Island görünümü.
import WidgetKit
import SwiftUI
import ActivityKit
import AppIntents

private let brandA = Color(red: 0.10, green: 0.24, blue: 1.00)
private let brandB = Color(red: 0.09, green: 0.83, blue: 0.96)
private let brand = LinearGradient(colors: [brandA, brandB], startPoint: .leading, endPoint: .trailing)
private let cardBg = Color(red: 0.04, green: 0.07, blue: 0.14)
private let routeIcon = "point.topleft.down.to.point.bottomright.curvepath.fill"

@main
struct RoutanLiveBundle: WidgetBundle {
    var body: some Widget { RoutanLiveWidget() }
}

struct TimerText: View {
    let s: RoutanLiveAttributes.ContentState
    var body: some View {
        if s.paused { Text(s.elapsed) } else { Text(s.timerStart, style: .timer) }
    }
}

struct BigButton<I: AppIntent>: View {
    let title: String
    let icon: String
    let intent: I
    var primary = false
    var danger = false
    var body: some View {
        Button(intent: intent) {
            HStack(spacing: 6) {
                Image(systemName: icon).font(.system(size: 15, weight: .bold))
                Text(title).font(.system(size: 14, weight: .bold)).lineLimit(1).minimumScaleFactor(0.7)
            }
            .foregroundStyle(primary ? Color.white : (danger ? Color(red: 1, green: 0.42, blue: 0.42) : Color.white))
            .frame(maxWidth: .infinity, minHeight: 46)
            .background(
                RoundedRectangle(cornerRadius: 14, style: .continuous)
                    .fill(primary ? AnyShapeStyle(brand) : AnyShapeStyle(Color.white.opacity(0.12)))
            )
        }
        .buttonStyle(.plain)
    }
}

struct StatBlock<V: View>: View {
    let value: V
    let label: String
    var body: some View {
        VStack(alignment: .leading, spacing: 1) {
            value.font(.system(size: 24, weight: .heavy, design: .rounded).monospacedDigit()).lineLimit(1)
            Text(label).font(.system(size: 11, weight: .semibold)).foregroundStyle(.white.opacity(0.6))
        }
    }
}

struct ActionRow: View {
    let s: RoutanLiveAttributes.ContentState
    var body: some View {
        if s.prompt != nil {
            HStack(spacing: 8) {
                BigButton(title: s.lSkip, icon: "xmark", intent: RoutanSkipIntent())
                BigButton(title: s.lAdd, icon: "mappin.and.ellipse", intent: RoutanAddIntent(), primary: true)
            }
        } else {
            HStack(spacing: 8) {
                BigButton(title: s.paused ? s.lResume : s.lPause, icon: s.paused ? "play.fill" : "pause.fill", intent: RoutanToggleIntent())
                BigButton(title: s.lMark, icon: "mappin.and.ellipse", intent: RoutanMarkIntent(), primary: true)
                BigButton(title: s.lStop, icon: "stop.fill", intent: RoutanStopIntent(), danger: true)
            }
        }
    }
}

struct LockView: View {
    let title: String
    let s: RoutanLiveAttributes.ContentState
    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(spacing: 6) {
                Image(systemName: routeIcon).font(.system(size: 14, weight: .bold)).foregroundStyle(brand)
                Text(title).font(.system(size: 15, weight: .heavy))
                Spacer()
                Circle().fill(s.paused ? Color.gray : Color(red: 0.9, green: 0.28, blue: 0.3)).frame(width: 7, height: 7)
                Text(s.status).font(.system(size: 12, weight: .semibold)).foregroundStyle(.white.opacity(0.85)).lineLimit(1)
            }
            if let p = s.prompt {
                Text(p).font(.system(size: 15, weight: .bold)).lineLimit(2)
            } else {
                HStack(alignment: .top, spacing: 22) {
                    StatBlock(value: TimerText(s: s), label: "⏱")
                    StatBlock(value: Text(s.km), label: s.unit)
                    StatBlock(value: Text("\(s.stops)"), label: s.stopsLabel)
                }
            }
            ActionRow(s: s)
        }
        .padding(16)
        .foregroundStyle(.white)
    }
}

struct RoutanLiveWidget: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: RoutanLiveAttributes.self) { ctx in
            LockView(title: ctx.attributes.title, s: ctx.state)
                .activityBackgroundTint(cardBg)
                .activitySystemActionForegroundColor(.white)
        } dynamicIsland: { ctx in
            DynamicIsland {
                DynamicIslandExpandedRegion(.leading) {
                    HStack(spacing: 4) {
                        Image(systemName: routeIcon).foregroundStyle(brand)
                        Text("\(ctx.state.km) \(ctx.state.unit)").font(.system(size: 16, weight: .heavy).monospacedDigit())
                    }
                }
                DynamicIslandExpandedRegion(.trailing) {
                    TimerText(s: ctx.state).font(.system(size: 16, weight: .heavy).monospacedDigit()).frame(maxWidth: 90, alignment: .trailing)
                }
                DynamicIslandExpandedRegion(.bottom) {
                    VStack(spacing: 8) {
                        Text(ctx.state.prompt ?? ctx.state.status).font(.system(size: 13, weight: .semibold)).lineLimit(1)
                        ActionRow(s: ctx.state)
                    }
                }
            } compactLeading: {
                Image(systemName: routeIcon).foregroundStyle(brand)
            } compactTrailing: {
                TimerText(s: ctx.state).font(.system(size: 13, weight: .bold).monospacedDigit()).frame(maxWidth: 56)
            } minimal: {
                Image(systemName: routeIcon).foregroundStyle(brand)
            }
            .keylineTint(brandB)
        }
    }
}

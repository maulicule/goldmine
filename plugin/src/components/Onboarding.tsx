// First-run 3-step intro. Shown when figma.clientStorage has no
// onboardingDismissed flag yet. Each step is a single hero illustration,
// title, body, and one or two actions.

import { Fragment, h, JSX } from "preact";
import type { TagName } from "../types";

interface OnboardingProps {
  step: number;
  onNext: () => void;
  onBack: () => void;
}

export function Onboarding({ step, onNext, onBack }: OnboardingProps): JSX.Element {
  return (
    <div class="gm-plugin">
      <div class="gm-onboard">
        <div class="gm-onboard-progress" aria-label={`Step ${step + 1} of 3`}>
          {[0, 1, 2].map((i) => (
            <span
              key={i}
              class={`gm-progress-dot${i === step ? " gm-progress-active" : ""}`}
            ></span>
          ))}
        </div>

        {step === 0 && <OnboardStep1 />}
        {step === 1 && <OnboardStep2 />}
        {step === 2 && <OnboardStep3 />}

        <div class="gm-onboard-actions">
          {step > 0 && (
            <button
              type="button"
              class="gm-action-btn"
              style={{ padding: "9px 18px" }}
              onClick={onBack}
            >
              ← Back
            </button>
          )}
          <button type="button" class="gm-primary-btn" onClick={onNext}>
            {step < 2 ? (step === 0 ? "Show me how →" : "Almost done →") : "Start using Goldmine"}
          </button>
        </div>
      </div>
    </div>
  );
}

function OnboardStep1(): JSX.Element {
  return (
    <Fragment>
      <div class="gm-onboard-hero" aria-hidden="true">
        <div class="gm-ring"></div>
        <div class="gm-ring gm-ring-2"></div>
        <div class="gm-ring gm-ring-3"></div>
        <div class="gm-core">G</div>
      </div>
      <p class="gm-onboard-title">Hi! Goldmine lives in your file.</p>
      <p class="gm-onboard-body">
        Every nugget you leave is stored inside the .fig — so notes survive duplicates and backups.
      </p>
    </Fragment>
  );
}

function OnboardStep2(): JSX.Element {
  return (
    <Fragment>
      <div class="gm-onboard-hero" aria-hidden="true" style={{ position: "relative" }}>
        <div
          style={{
            position: "absolute",
            inset: "16px",
            border: "2px dashed var(--gm-peach-edge)",
            borderRadius: "8px",
            opacity: 0.5,
          }}
        ></div>
        <svg
          viewBox="0 0 40 40"
          style={{
            position: "absolute",
            right: "-2px",
            top: "-8px",
            width: "40px",
            height: "40px",
            overflow: "visible",
          }}
        >
          <circle cx="20" cy="20" r="17" fill="none" stroke="var(--gm-surface)" stroke-width="3" />
          <circle cx="20" cy="20" r="17" fill="var(--gm-butter)" stroke="var(--gm-butter-edge)" />
          <text
            x="20"
            y="20"
            dominant-baseline="central"
            text-anchor="middle"
            font-family="DM Sans"
            font-size="16"
            font-weight="600"
            fill="var(--gm-butter-ink)"
          >
            1
          </text>
        </svg>
      </div>
      <p class="gm-onboard-title">Pick. Type. Drop.</p>
      <p class="gm-onboard-body">
        Select an element, write what you'd say, and it becomes a pin on the canvas. Text, links,
        images — all in one nugget.
      </p>
    </Fragment>
  );
}

function OnboardStep3(): JSX.Element {
  const tags: Array<{
    tag: TagName;
    num: number;
    pos: { left?: string; right?: string; top?: string; bottom?: string };
  }> = [
    { tag: "sage", num: 1, pos: { left: "0", top: "18px" } },
    { tag: "peach", num: 2, pos: { right: "0", top: "4px" } },
    { tag: "lilac", num: 3, pos: { right: "32px", bottom: "-4px" } },
  ];
  return (
    <Fragment>
      <div class="gm-onboard-hero" aria-hidden="true" style={{ position: "relative" }}>
        {tags.map((t) => (
          <span
            key={t.tag}
            data-tag={t.tag}
            style={{ position: "absolute", width: "40px", height: "40px", ...t.pos }}
          >
            <svg viewBox="0 0 40 40" style={{ width: "100%", height: "100%", overflow: "visible" }}>
              <circle cx="20" cy="20" r="17" fill="none" stroke="var(--gm-surface)" stroke-width="3" />
              <circle
                cx="20"
                cy="20"
                r="17"
                fill={`var(--gm-${t.tag})`}
                stroke={`var(--gm-${t.tag}-edge)`}
              />
              <text
                x="20"
                y="20"
                dominant-baseline="central"
                text-anchor="middle"
                font-family="DM Sans"
                font-size="16"
                font-weight="600"
                fill={`var(--gm-${t.tag}-ink)`}
              >
                {t.num}
              </text>
            </svg>
          </span>
        ))}
      </div>
      <p class="gm-onboard-title">Tag with your team's vocabulary.</p>
      <p class="gm-onboard-body">
        Defaults are Idea, Bug, Decision, Question, Spec. Admins can rename slots from Settings.
      </p>
    </Fragment>
  );
}

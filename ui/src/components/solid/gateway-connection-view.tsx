import type { JSX } from "@solidjs/web";
import { For, Show } from "solid-js";
import type { GatewayStatus } from "../../lib/gateway-status.ts";
import { t } from "../../lib/reactive/i18n.ts";

/** Cold connections use the real shell; presented conversations retain their own feedback. */
export function GatewayConnectionView(props: {
  kind: GatewayStatus;
  retryPending: boolean;
  hasFailedAttempt?: boolean;
  reconnectAt?: number;
  onRetry: () => void;
  onReload: () => Promise<boolean>;
}): JSX.Element {
  const state = () => {
    if (props.kind === "connecting" && props.hasFailedAttempt) {
      return "reconnecting";
    }
    if (props.kind === "offline" && props.reconnectAt !== undefined) {
      return "reconnecting";
    }
    if (props.kind === "offline" && props.retryPending) {
      return "connecting";
    }
    if (props.kind === "suspending") {
      return "pausing";
    }
    if (props.kind === "suspended") {
      return "paused";
    }
    if (props.kind === "reload-required") {
      return "reload";
    }
    return props.kind;
  };
  const busy = () => !["offline", "paused", "reload"].includes(state());
  const canRetry = () => state() === "offline" && !props.retryPending;
  // The mascot is the busy indicator; settled, it looks toward the button or up at the news.
  const pose = () =>
    busy() ? "busy" : state() === "offline" ? "error" : state() === "reload" ? "updated" : "rest";
  return (
    <section
      class="gateway-connection-view"
      aria-labelledby="gateway-connection-title"
      data-connection-state={state()}
    >
      <div class="gateway-connection-view__body">
        <GatewayMascot pose={pose()} />
        <h1 id="gateway-connection-title">{t("connection.workspace." + state() + ".title")}</h1>
        <p class="gateway-connection-view__description" role="status" aria-live="polite">
          {t("connection.workspace." + state() + ".description")}
        </p>
        <div class="gateway-connection-view__actions">
          <Show when={canRetry()}>
            <button class="btn primary" type="button" onClick={() => props.onRetry()}>
              {t("connection.workspace.tryAgain")}
            </button>
          </Show>
          <Show when={state() === "reload"}>
            <button class="btn primary" type="button" onClick={() => void props.onReload()}>
              {t("connection.workspace.reloadAction")}
            </button>
          </Show>
        </div>
      </div>
    </section>
  );
}

/** The Halo brand mark: a luminous ring with orbiting sparks. */
export function GatewayMascot(props: { pose: "busy" | "error" | "updated" | "rest" }): JSX.Element {
  return (
    <span class="gateway-mascot mount-fallback__mascot" data-pose={props.pose} aria-hidden="true">
      <span class="gateway-mascot__ground mount-fallback__mascot-ground" />
      <svg class="gateway-mascot__figure mount-fallback__mascot-figure" viewBox="-2 2 124 112">
        <path fill-rule="evenodd" fill="currentColor" d="M16,58 a44,44 0 1,0 88,0 a44,44 0 1,0 -88,0 Z M26,58 a34,34 0 1,0 68,0 a34,34 0 1,0 -68,0 Z"/>
        <circle cx="60" cy="14" r="9" fill="currentColor">
          <animateTransform attributeName="transform" type="rotate" from="0 60 58" to="360 60 58" dur="7s" repeatCount="indefinite"/>
        </circle>
        <circle cx="60" cy="102" r="6" fill="currentColor" opacity="0.7">
          <animateTransform attributeName="transform" type="rotate" from="360 60 58" to="0 60 58" dur="11s" repeatCount="indefinite"/>
        </circle>
      </svg>
    </span>
  );
}

export function GatewayWordmarkText(props: {
  class: string;
  fill: string;
  label: string;
}): JSX.Element {
  return (
    <svg
      class={props.class}
      viewBox="203 0 567 180"
      fill="none"
      role="img"
      aria-label={props.label}
    >
      <g fill={props.fill} transform="translate(200.5 116.564)">
        <use href="#openclaw-wordmark-letters" />
      </g>
    </svg>
  );
}

export function GatewaySidebarSkeleton(): JSX.Element {
  return (
    <div class="sidebar-connection-skeleton" aria-hidden="true">
      <span class="sidebar-connection-skeleton__brand">
        <span class="brand-halo brand-halo--sm" aria-hidden="true">
          <span class="brand-halo__ring" />
          <span class="brand-halo__orbit">
            <i class="brand-halo__spark" />
          </span>
        </span>
      </span>
      <div class="sidebar-connection-skeleton__rows">
        <For each={[0, 1, 2, 3]}>
          {() => (
            <span class="sidebar-connection-skeleton__row">
              <span />
              <span />
            </span>
          )}
        </For>
      </div>
    </div>
  );
}

export function GatewayIdentityPlaceholder(props: { kind: "agent" | "user" }): JSX.Element {
  return <span class="gateway-identity-placeholder" data-kind={props.kind} aria-hidden="true" />;
}

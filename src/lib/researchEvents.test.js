import test from "node:test";
import assert from "node:assert/strict";
import { notifyResearchDataChanged, subscribeToResearchDataChanges } from "./researchEvents.js";

function installFakeWindow() {
  const target = new EventTarget();
  const stored = {};
  globalThis.window = {
    addEventListener: target.addEventListener.bind(target),
    removeEventListener: target.removeEventListener.bind(target),
    dispatchEvent: target.dispatchEvent.bind(target),
    localStorage: { setItem: (key, value) => { stored[key] = value; } },
  };
  return { target, stored };
}

test.afterEach(() => {
  delete globalThis.window;
});

test("subscribers are told when research data changes in the same tab", () => {
  installFakeWindow();
  let calls = 0;
  const unsubscribe = subscribeToResearchDataChanges(() => { calls += 1; });

  notifyResearchDataChanged();
  notifyResearchDataChanged();
  assert.equal(calls, 2);

  unsubscribe();
  notifyResearchDataChanged();
  assert.equal(calls, 2, "no calls after unsubscribing");
});

test("a change also writes a timestamp so other open tabs refresh", () => {
  const { stored } = installFakeWindow();
  notifyResearchDataChanged();
  assert.match(stored["csdrepoai:research-data-changed-at"], /^\d+$/);
});

test("subscribers react to the storage event from another tab, and only that key", () => {
  const { target } = installFakeWindow();
  let calls = 0;
  subscribeToResearchDataChanges(() => { calls += 1; });

  const storageEvent = (key) => Object.assign(new Event("storage"), { key });
  target.dispatchEvent(storageEvent("some-other-key"));
  assert.equal(calls, 0);
  target.dispatchEvent(storageEvent("csdrepoai:research-data-changed-at"));
  assert.equal(calls, 1);
});

test("notifying still works when browser storage is blocked", () => {
  installFakeWindow();
  globalThis.window.localStorage = { setItem: () => { throw new Error("blocked"); } };
  let calls = 0;
  subscribeToResearchDataChanges(() => { calls += 1; });
  assert.doesNotThrow(() => notifyResearchDataChanged());
  assert.equal(calls, 1);
});

test("both functions are safe to call outside a browser", () => {
  assert.doesNotThrow(() => notifyResearchDataChanged());
  const unsubscribe = subscribeToResearchDataChanges(() => {});
  assert.equal(typeof unsubscribe, "function");
  assert.doesNotThrow(unsubscribe);
});

"use client";

import { useEffect, useState } from "react";

const NOTICE_KEY = "vulnscope.privacy-notice-acknowledged";

export default function StorageConsent() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    try {
      setVisible(window.localStorage.getItem(NOTICE_KEY) !== "yes");
    } catch (error) {
      console.error("Privacy notice preference could not be read:", error);
      setVisible(true);
    }
  }, []);

  function acknowledge() {
    try {
      window.localStorage.setItem(NOTICE_KEY, "yes");
    } catch (error) {
      console.error("Privacy notice preference could not be saved:", error);
    }
    setVisible(false);
  }

  if (!visible) return null;
  return (
    <aside className="privacy-notice" role="region" aria-label="Privacy and browser storage notice">
      <div>
        <strong>Privacy &amp; browser storage</strong>
        <p>
          VulnScope uses browser storage for your inventory and saved work. It currently uses no
          advertising or analytics cookies. AI prompts are sent to the configured provider.
          <a href="/privacy"> Read the privacy policy</a>
        </p>
      </div>
      <button type="button" onClick={acknowledge}>Acknowledge</button>
    </aside>
  );
}
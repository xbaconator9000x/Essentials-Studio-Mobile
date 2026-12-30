import { useState, useSyncExternalStore } from "react";
import { downloadFile, onWaitingFile, waitingFile, type WaitingFile } from "../../services/giveFile";
import { BottomSheet } from "./BottomSheet";
import "./SaveFileSheet.css";

/** Only ever shown on an iPhone or iPad: see giveFile. */
export function SaveFileSheet() {
  const waiting = useSyncExternalStore(onWaitingFile, waitingFile);
  return waiting && <Sheet key={waiting.file.name + waiting.file.lastModified} waiting={waiting} />;
}

function Sheet({ waiting: { file, done } }: { waiting: WaitingFile }) {
  const [failed, setFailed] = useState(false);
  const share = async () => {
    try {
      await navigator.share({ files: [file] });
      done("requested");
    } catch (cause) {
      // Closing the share sheet leaves this open, so it can be tried again.
      if (!(cause instanceof DOMException && cause.name === "AbortError")) setFailed(true);
    }
  };
  return (
    <div className="save-file">
      <BottomSheet title="Your file is ready" onClose={() => done("cancelled")}>
        <div className="save-file-body">
          <p><strong>{file.name}</strong></p>
          <button type="button" className="is-main" onClick={() => void share()}>Save or send</button>
          <p>Choose <strong>Save to Files</strong> to keep it on this device.</p>
          {failed && <p role="alert">That did not open. Try a download instead.</p>}
          <button type="button" onClick={() => { downloadFile(file, file.name); done("requested"); }}>Download</button>
        </div>
      </BottomSheet>
    </div>
  );
}

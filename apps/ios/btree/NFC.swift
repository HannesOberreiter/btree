import CoreNFC
import WebKit

// WKWebView has no Web NFC. This bridge gives the web app NFC through Core NFC.
// The web app (apps/web/src/composables/useNFC.ts) sends the texts of the NFC sheet,
// so the wrapper has no own UI texts.
//
// Messages from the web app to `window.webkit.messageHandlers.nfc`:
//   { action: "read", alert }                                     read tags until the session ends
//   { action: "write", alert, done, error, records: [{ recordType: "url" | "empty", id?, data? }] }
//   { action: "abort" }
// Events from the bridge to `window.btreeNFCReceive(event)`:
//   { type: "reading", records: [{ recordType, mediaType, id, data }] }
//   { type: "written" }
//   { type: "end", reason: "done" | "cancel" | "timeout" | "error" }

// The web app shows NFC buttons only when this flag is set.
let nfcAvailableSource = "window.btreeNFCAvailable = true;"

final class NFCBridge: NSObject {
    static var available: Bool { NFCNDEFReaderSession.readingAvailable }

    private weak var webView: WKWebView?
    private var session: NFCNDEFReaderSession?
    // The session does not keep its delegate, so the bridge keeps it.
    private var delegate: NFCNDEFReaderSessionDelegate?

    func handle(_ message: WKScriptMessage) {
        // Accept messages only from the main frame of the web app, not from sign-in pages.
        guard message.frameInfo.isMainFrame,
              allowedOrigins.contains(where: { hostMatches(message.frameInfo.securityOrigin.host, domain: $0) }),
              let body = message.body as? [String: Any],
              let action = body["action"] as? String else { return }

        webView = message.webView
        switch action {
        case "read":
            start(delegate: NFCReadDelegate(bridge: self), alert: body["alert"] as? String)
        case "write":
            guard let ndefMessage = makeMessage(body["records"]) else {
                send(["type": "end", "reason": "error"])
                return
            }
            let writeDelegate = NFCWriteDelegate(
                bridge: self,
                message: ndefMessage,
                doneText: body["done"] as? String ?? "",
                errorText: body["error"] as? String ?? ""
            )
            start(delegate: writeDelegate, alert: body["alert"] as? String)
        case "abort":
            // The web app resets its state itself, so the bridge sends no end event.
            let abortedSession = session
            session = nil
            delegate = nil
            abortedSession?.invalidate()
        default:
            break
        }
    }

    private func start(delegate: NFCNDEFReaderSessionDelegate, alert: String?) {
        guard NFCBridge.available else {
            send(["type": "end", "reason": "error"])
            return
        }
        // Only one session can run. The end event of the old session is ignored, see sessionEnded.
        session?.invalidate()
        let newSession = NFCNDEFReaderSession(delegate: delegate, queue: nil, invalidateAfterFirstRead: false)
        if let alert, !alert.isEmpty {
            newSession.alertMessage = alert
        }
        self.delegate = delegate
        session = newSession
        newSession.begin()
    }

    // `reason` replaces the reason of the error. Core NFC can report an invalidate() of the app
    // as a cancel of the user, so the write delegate gives "done" or "error" itself.
    func sessionEnded(_ endedSession: NFCNDEFReaderSession, error: Error, reason: String? = nil) {
        DispatchQueue.main.async { [weak self] in
            guard let self, endedSession === self.session else { return }
            self.session = nil
            self.delegate = nil
            self.send(["type": "end", "reason": reason ?? Self.reason(error)])
        }
    }

    func send(_ event: [String: Any]) {
        DispatchQueue.main.async { [weak self] in
            // Send tag data only to the web app, not to a sign-in page in the same web view.
            guard let webView = self?.webView,
                  let host = webView.url?.host,
                  allowedOrigins.contains(where: { hostMatches(host, domain: $0) }) else { return }
            webView.callAsyncJavaScript(
                "if (window.btreeNFCReceive) { window.btreeNFCReceive(event); }",
                arguments: ["event": event],
                in: nil,
                in: .page
            )
        }
    }

    func sendReading(_ messages: [NFCNDEFMessage]) {
        for message in messages {
            send(["type": "reading", "records": message.records.map(Self.recordToDictionary)])
        }
    }

    private static func reason(_ error: Error) -> String {
        switch (error as? NFCReaderError)?.code {
        case .readerSessionInvalidationErrorUserCanceled:
            return "cancel"
        case .readerSessionInvalidationErrorSessionTimeout:
            return "timeout"
        default:
            return "error"
        }
    }

    // Same record format as Web NFC, so the web app can use one code path.
    private static func recordToDictionary(_ record: NFCNDEFPayload) -> [String: Any] {
        let type = String(data: record.type, encoding: .utf8) ?? ""
        var recordType = "unknown"
        var mediaType = ""
        var data = String(data: record.payload, encoding: .utf8) ?? ""

        switch record.typeNameFormat {
        case .empty:
            recordType = "empty"
        case .nfcWellKnown where type == "U":
            recordType = "url"
            data = record.wellKnownTypeURIPayload()?.absoluteString ?? ""
        case .nfcWellKnown where type == "T":
            recordType = "text"
            data = record.wellKnownTypeTextPayload().0 ?? ""
        case .media:
            recordType = "mime"
            mediaType = type
        case .absoluteURI:
            recordType = "absolute-url"
            data = type
        default:
            break
        }

        return [
            "recordType": recordType,
            "mediaType": mediaType,
            "id": String(data: record.identifier, encoding: .utf8) ?? "",
            "data": data,
        ]
    }

    private func makeMessage(_ value: Any?) -> NFCNDEFMessage? {
        guard let records = value as? [[String: Any]], !records.isEmpty else { return nil }
        var payloads: [NFCNDEFPayload] = []
        for record in records {
            switch record["recordType"] as? String {
            case "url":
                guard let urlString = record["data"] as? String,
                      let url = URL(string: urlString),
                      let uri = NFCNDEFPayload.wellKnownTypeURIPayload(url: url) else { return nil }
                let id = record["id"] as? String ?? ""
                payloads.append(NFCNDEFPayload(format: uri.typeNameFormat, type: uri.type, identifier: Data(id.utf8), payload: uri.payload))
            case "empty":
                payloads.append(NFCNDEFPayload(format: .empty, type: Data(), identifier: Data(), payload: Data()))
            default:
                return nil
            }
        }
        return NFCNDEFMessage(records: payloads)
    }
}

// Read mode: Core NFC reads the NDEF message of each tag until the session ends (60 seconds).
final class NFCReadDelegate: NSObject, NFCNDEFReaderSessionDelegate {
    private weak var bridge: NFCBridge?

    init(bridge: NFCBridge) {
        self.bridge = bridge
    }

    func readerSession(_ session: NFCNDEFReaderSession, didDetectNDEFs messages: [NFCNDEFMessage]) {
        bridge?.sendReading(messages)
    }

    func readerSession(_ session: NFCNDEFReaderSession, didInvalidateWithError error: Error) {
        bridge?.sessionEnded(session, error: error)
    }
}

// Write mode: connect to one tag, write the message, and end the session.
final class NFCWriteDelegate: NSObject, NFCNDEFReaderSessionDelegate {
    private weak var bridge: NFCBridge?
    private let message: NFCNDEFMessage
    private let doneText: String
    private let errorText: String
    private var written = false
    private var failed = false

    init(bridge: NFCBridge, message: NFCNDEFMessage, doneText: String, errorText: String) {
        self.bridge = bridge
        self.message = message
        self.doneText = doneText
        self.errorText = errorText
    }

    // Core NFC calls didDetect tags instead of this function, because this delegate implements it.
    func readerSession(_ session: NFCNDEFReaderSession, didDetectNDEFs messages: [NFCNDEFMessage]) {}

    func readerSession(_ session: NFCNDEFReaderSession, didDetect tags: [NFCNDEFTag]) {
        guard tags.count == 1, let tag = tags.first else {
            // More than one tag: wait, then try again.
            DispatchQueue.global().asyncAfter(deadline: .now() + .milliseconds(500)) {
                session.restartPolling()
            }
            return
        }

        session.connect(to: tag) { [weak self] error in
            guard let self else { return }
            if error != nil {
                return self.fail(session)
            }
            tag.queryNDEFStatus { status, _, error in
                guard error == nil, status == .readWrite else {
                    return self.fail(session)
                }
                tag.writeNDEF(self.message) { error in
                    if error != nil {
                        return self.fail(session)
                    }
                    self.written = true
                    if !self.doneText.isEmpty {
                        session.alertMessage = self.doneText
                    }
                    session.invalidate()
                    self.bridge?.send(["type": "written"])
                }
            }
        }
    }

    func readerSession(_ session: NFCNDEFReaderSession, didInvalidateWithError error: Error) {
        bridge?.sessionEnded(session, error: error, reason: written ? "done" : failed ? "error" : nil)
    }

    private func fail(_ session: NFCNDEFReaderSession) {
        failed = true
        if errorText.isEmpty {
            session.invalidate()
        } else {
            session.invalidate(errorMessage: errorText)
        }
    }
}

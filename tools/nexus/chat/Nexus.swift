import Combine
import SwiftUI
import LocalAuthentication

struct Reply: Codable {
    let text, source, limit: String
}
struct Message: Identifiable {
    let id = UUID()
    let question: String
    var reply: Reply?
}

@MainActor final class Session: ObservableObject {
    @Published var unlocked = false
    @Published var checking = false
    @Published var notice = ""
    @Published var draft = ""
    @Published var messages: [Message] = []
    var process: Process?
    var auth: LAContext?
    var lastActive = Date()
    var waiting: Bool { !messages.isEmpty && messages.last?.reply == nil }

    func unlock() {
        guard !checking else { return }
        let context = LAContext()
        auth = context
        checking = true
        notice = ""
        Task {
            do {
                let ok = try await context.evaluatePolicy(.deviceOwnerAuthentication,
                    localizedReason: "Unlock your private Nexus conversation and read local home and calendar summaries.")
                if auth === context && ok {
                    lastActive = Date()
                    unlocked = true
                }
            } catch {
                if auth === context { notice = "Still locked. Use your Mac login to try again." }
            }
            if auth === context { checking = false; auth = nil }
            context.invalidate()
        }
    }
    func clear() {
        if let task = process, task.isRunning { task.terminate() }
        process = nil
        messages = []
        draft = ""
    }
    func lock() {
        auth?.invalidate()
        auth = nil
        checking = false
        unlocked = false
        clear()
    }
    func ask(_ raw: String) {
        let question = String(raw.trimmingCharacters(in:.whitespacesAndNewlines).prefix(1200))
        guard unlocked, !waiting, !question.isEmpty else { return }
        lastActive = Date()
        draft = ""
        let recent = messages.suffix(3).flatMap { m in
            [["role":"user","content":String(m.question.prefix(700))],
             ["role":"assistant","content":String((m.reply?.text ?? "").prefix(700))]]
        }
        let item = Message(question:question)
        messages.append(item)
        if messages.count > 30 { messages.removeFirst() }
        let task = Process()
        process = task
        let resources = Bundle.main.resourceURL!
        guard let runtime = Bundle.main.object(forInfoDictionaryKey:"NexusNode") as? String else { return }
        task.executableURL = URL(fileURLWithPath:runtime)
        task.arguments = ["--no-warnings",resources.appendingPathComponent("tools/nexus/chat/worker.mjs").path]
        task.environment = ["HOME": FileManager.default.homeDirectoryForCurrentUser.path,"PATH":"/usr/bin:/bin","LANG":"en_US.UTF-8"]
        let input = Pipe(), output = Pipe()
        task.standardInput = input
        task.standardOutput = output
        task.standardError = FileHandle.nullDevice
        let failure = Reply(text:"The local assistant didn’t respond.",source:"Nexus Chat",limit:"Check Ollama and try again.")
        do {
            var request: [String:Any] = ["question":question, "history":recent]
            // Only an unlocked native window can supply the local calendar snapshot.
            let folder = FileManager.default.homeDirectoryForCurrentUser.appendingPathComponent(".config/park-ave-digital-twin/Nexus/Chat")
            if question.range(of:#"(?i)\b(prepare|pack|bring|wear|calendar|schedule|agenda|plans?|events?|appointments?)\b"#,options:.regularExpression) != nil,
               let calendar = try? Data(contentsOf:folder.appendingPathComponent("agenda.json")),
               calendar.count < 45000,
               let copy = try? JSONSerialization.jsonObject(with:calendar) as? [String:Any],
               let at = copy["at"] as? Double,
               (0..<900).contains(Date().timeIntervalSince1970 - at/1000) {
                request["schedule"] = copy
            }
            let payload = try JSONSerialization.data(withJSONObject:request)
            try task.run()
            DispatchQueue.global(qos:.userInitiated).async { [weak self] in
                try? input.fileHandleForWriting.write(contentsOf:payload)
                try? input.fileHandleForWriting.close()
                let data = output.fileHandleForReading.readDataToEndOfFile()
                let answer = try? JSONDecoder().decode(Reply.self,from:data)
                DispatchQueue.main.async { [weak self] in
                    guard let self, self.unlocked, self.messages.last?.id == item.id else { return }
                    self.process = nil
                    self.messages[self.messages.count-1].reply = answer ?? failure
                }
            }
        } catch { messages[messages.count-1].reply = failure; process = nil }
    }
}

struct Chat: View {
    @ObservedObject var session: Session
    @FocusState private var typing: Bool
    let prompts = [
        ("thermometer.medium","How warm was the office last night?"),
        ("flame","When did the thermostat last call for heat?"),
        ("calendar","What should I prepare for tomorrow?"),
        ("waveform.path.ecg","Any device alerts right now?")
    ]
    var body: some View {
        VStack(spacing:0) {
            HStack {
                Image(systemName:"sparkle").foregroundStyle(.mint)
                Text("Nexus").font(.system(size:23,weight:.medium,design:.serif))
                Spacer()
                Button("Clear chat"){session.clear()}
                Button("Lock", systemImage:"lock"){session.lock()}
            }.padding(20)
            Divider()
            ScrollViewReader { proxy in
                ScrollView {
                    VStack(alignment:.leading,spacing:20) {
                        if session.messages.isEmpty {
                            Text("What would you like to know?").font(.system(size:27,design:.serif)).padding(.top,16)
                            ForEach(prompts,id:\.1){ icon,q in
                                Button {session.ask(q)} label: {
                                    HStack(spacing:14){
                                        Image(systemName:icon).frame(width:22).foregroundStyle(.mint)
                                        Text(q).multilineTextAlignment(.leading)
                                        Spacer()
                                        Image(systemName:"arrow.up.right").foregroundStyle(.secondary)
                                    }.padding(15).background(.white.opacity(0.06),in:RoundedRectangle(cornerRadius:14))
                                }.buttonStyle(.plain)
                            }
                        }
                        ForEach(session.messages){ message in
                            Text(verbatim:message.question).padding(14).background(.teal.opacity(0.27),in:RoundedRectangle(cornerRadius:16)).frame(maxWidth:.infinity,alignment:.trailing)
                            if let r = message.reply {
                                VStack(alignment:.leading,spacing:9) {
                                    Text(verbatim:r.text).lineSpacing(4).textSelection(.enabled)
                                    Text(verbatim:r.source).foregroundStyle(.mint).font(.callout)
                                    Text(verbatim:r.limit).foregroundStyle(.secondary).font(.callout)
                                }
                            } else { HStack { ProgressView().controlSize(.small); Text("Checking locally…").foregroundStyle(.secondary) } }
                        }
                        Color.clear.frame(height:1).id("end")
                    }.padding(24).frame(maxWidth:760)
                }.onChange(of:session.waiting){_,_ in proxy.scrollTo("end",anchor:.bottom)}
            }
            VStack(spacing:10){
                HStack(alignment:.bottom) {
                    TextField("Ask Nexus…",text:$session.draft,axis:.vertical)
                        .textFieldStyle(.plain).lineLimit(1...5).focused($typing)
                        .onChange(of:session.draft){_,_ in session.lastActive = Date()}
                        .onSubmit {session.ask(session.draft)}
                        .padding(.vertical,7)
                    Button {session.ask(session.draft)} label:{Image(systemName:"arrow.up.circle.fill").font(.title)}
                        .buttonStyle(.plain).foregroundStyle(.mint).accessibilityLabel("Send")
                        .disabled(session.waiting || session.draft.trimmingCharacters(in:.whitespacesAndNewlines).isEmpty)
                        .keyboardShortcut(.return,modifiers:[])
                }.padding(12).background(.white.opacity(0.09),in:RoundedRectangle(cornerRadius:18))
                Text("On this Mac  ·  Read only  ·  Locks after 5 minutes").font(.caption).foregroundStyle(.secondary)
            }.padding(18)
        }.font(.system(size:15)).onAppear{typing=true}
    }
}

@main struct NexusApp: App {
    @StateObject private var session = Session()
    let timer = Timer.publish(every:5,on:.main,in:.common).autoconnect()
    var body: some Scene {
        Window("Nexus Chat",id:"chat") {
            Group {
                if session.unlocked { Chat(session:session) }
                else {
                    VStack(spacing:18) {
                        Image(systemName:"sparkle").font(.system(size:50)).foregroundStyle(.mint)
                        Text("Nexus").font(.system(size:48,design:.serif))
                        Text("Private home assistant").foregroundStyle(.secondary).font(.title3)
                        Button("Unlock with Mac"){session.unlock()}
                            .controlSize(.large).buttonStyle(.borderedProminent).tint(.teal)
                            .disabled(session.checking).keyboardShortcut(.defaultAction).padding(.top,14)
                        if !session.notice.isEmpty {Text(session.notice).foregroundStyle(.secondary)}
                        Text("Read only • Conversations clear on lock").font(.callout).foregroundStyle(.secondary)
                    }
                }
            }.frame(minWidth:440,maxWidth:.infinity,minHeight:520,maxHeight:.infinity)
            .background(LinearGradient(colors:[Color(red:0.08,green:0.21,blue:0.23),Color(red:0.06,green:0.11,blue:0.15)],startPoint:.topLeading,endPoint:.bottomTrailing))
            .preferredColorScheme(.dark)
            .onReceive(timer){ _ in if session.unlocked && Date().timeIntervalSince(session.lastActive)>=300 {session.lock()} }
            .onReceive(NSWorkspace.shared.notificationCenter.publisher(for:NSWorkspace.willSleepNotification)){_ in session.lock()}
            .onReceive(NSWorkspace.shared.notificationCenter.publisher(for:NSWorkspace.sessionDidResignActiveNotification)){_ in session.lock()}
            .onReceive(DistributedNotificationCenter.default().publisher(for:Notification.Name("com.apple.screenIsLocked"))){_ in session.lock()}
            .onDisappear {session.lock()}
        }.defaultSize(width:630,height:735)
    }
}

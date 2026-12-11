/**
 * The one-minute answer to "what does this app do?", in plain lines. Every line is something the code
 * does: the local server, the provider's model, the project folder, the offline check, the reporter.
 */
export const WHAT_THIS_DOES = {
  title: "What this does",
  lines: [
    "You write a request in plain words. A small server on this machine does the work; it starts with the app and stops with it.",
    "The model belongs to the provider you connect. Your request, the files it reads and its answer travel to that provider.",
    "It reads and changes files in the project folder you opened.",
    "Your key is kept on this machine and checked here, without the network. The app calls the key server only to get or renew a key.",
    "A crash report leaves this machine only when the build has an error reporter and you press Report.",
    "No account. No plan. No upgrade screen.",
  ],
} as const

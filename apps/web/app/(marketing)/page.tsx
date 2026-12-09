import {
  ArrowRight,
  Check,
  ChartLine,
  CloudCheck,
  Download,
  ListChecks,
  Timer,
  TrendingUp,
  Trophy,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

const FEATURES: { icon: LucideIcon; title: string; body: string }[] = [
  {
    icon: TrendingUp,
    title: "Suggestions you can follow",
    body: "Double progression: add reps inside your range, then add weight. Every suggestion tells you why.",
  },
  {
    icon: Timer,
    title: "Two taps per set",
    body: "Your plan fills in the weight and reps. Confirm the set and the rest timer starts on its own.",
  },
  {
    icon: CloudCheck,
    title: "Nothing gets lost",
    body: "Each set is saved the moment you log it. A refresh or a flat battery never costs you a workout.",
  },
  {
    icon: Trophy,
    title: "Records, found for you",
    body: "Heaviest weight, best estimated 1-rep max, most reps at a weight and best set volume, checked after every set.",
  },
  {
    icon: ChartLine,
    title: "Progress you can see",
    body: "Strength and volume per exercise, weekly hard sets per muscle, and a smoothed body weight trend.",
  },
  {
    icon: Download,
    title: "Your data stays yours",
    body: "Download everything as JSON or CSV at any time, or delete your account and all of its data.",
  },
];

const STEPS = [
  {
    title: "Build a routine",
    body: "Pick exercises from the library, set sets × a rep range, rest time and weight increment. Or start from a template.",
  },
  {
    title: "Log your sets",
    body: "Start the workout from your phone. Last session's numbers sit next to every exercise, so you know what to beat.",
  },
  {
    title: "Follow the suggestion",
    body: "Next time, each exercise shows what to do: add a rep, add weight, repeat, or take a lighter session.",
  },
];

const RULES = [
  {
    when: "Every set reached the top of your range",
    then: "Add weight, start again at the bottom",
  },
  { when: "Every set reached at least the bottom", then: "Same weight, one more rep" },
  { when: "A set fell short of the range", then: "Same weight, repeat" },
  { when: "Fell short two sessions in a row", then: "10% lighter, build back up" },
];

/** An illustration of the workout screen (example numbers, not anyone's data). */
function ExerciseCardPreview() {
  const sets = [
    { kg: "62.5", reps: 8, done: true },
    { kg: "62.5", reps: 8, done: true },
    { kg: "62.5", reps: 8, done: false },
  ];
  return (
    <figure
      className="w-full max-w-sm rounded-xl border bg-card p-5 shadow-sm"
      aria-label="Example of an exercise card"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-semibold">Barbell Bench Press</p>
          <p className="text-sm text-muted-foreground">3 sets × 8–12 reps</p>
        </div>
        <Badge variant="secondary">Example</Badge>
      </div>
      <div className="mt-4 rounded-lg border border-primary/30 bg-primary/5 p-3">
        <p className="flex items-center gap-2 text-sm font-semibold text-primary">
          <TrendingUp className="size-4" aria-hidden="true" />
          Increase weight: 62.5 kg × 8
        </p>
        <p className="mt-1 text-sm text-muted-foreground">All 3 sets reached 12 reps at 60 kg.</p>
      </div>
      <p className="mt-4 text-xs font-medium tracking-wide text-muted-foreground uppercase">
        Last time: 60 kg × 12, 12, 12
      </p>
      <table className="mt-2 w-full text-sm tabular-nums">
        <thead className="text-left text-xs text-muted-foreground">
          <tr>
            <th className="py-1 font-medium">Set</th>
            <th className="py-1 font-medium">kg</th>
            <th className="py-1 font-medium">Reps</th>
            <th className="py-1 text-right font-medium">
              <span className="sr-only">Done</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {sets.map((s, i) => (
            <tr key={i} className="border-t">
              <td className="py-2 text-muted-foreground">{i + 1}</td>
              <td className="py-2 font-medium">{s.kg}</td>
              <td className="py-2 font-medium">{s.reps}</td>
              <td className="py-2 text-right">
                <span
                  className={
                    s.done
                      ? "inline-flex size-7 items-center justify-center rounded-md bg-success text-success-foreground"
                      : "inline-flex size-7 items-center justify-center rounded-md border border-input"
                  }
                >
                  {s.done ? (
                    <Check className="size-4" aria-label="Done" />
                  ) : (
                    <span className="sr-only">Not done</span>
                  )}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}

export default function LandingPage() {
  return (
    <>
      {/* Hero */}
      <section className="mx-auto grid w-full max-w-6xl items-center gap-12 px-4 py-16 md:grid-cols-2 md:px-6 md:py-24">
        <div>
          <p className="mb-4 text-sm font-semibold text-primary">
            Workout tracker with progressive overload
          </p>
          <h1 className="text-4xl font-bold sm:text-5xl lg:text-6xl">
            Lift with a plan. See it work.
          </h1>
          <p className="mt-5 max-w-xl text-lg text-muted-foreground">
            Build your routines, log every set from your phone, and get a clear suggestion for your
            next session: when to add a rep, when to add weight, and when to back off.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Button size="lg" asChild>
              <Link href="/signup">
                Create a free account
                <ArrowRight data-icon="inline-end" aria-hidden="true" />
              </Link>
            </Button>
            <Button size="lg" variant="outline" asChild>
              <Link href="/login">Log in</Link>
            </Button>
          </div>
          <p className="mt-4 text-sm text-muted-foreground">
            Works in any browser. No app to install.
          </p>
        </div>
        <div className="flex justify-center md:justify-end">
          <ExerciseCardPreview />
        </div>
      </section>

      {/* Features */}
      <section id="features" className="scroll-mt-20 border-t bg-card">
        <div className="mx-auto w-full max-w-6xl px-4 py-16 md:px-6 md:py-24">
          <h2 className="text-3xl font-bold">
            Everything a training log needs. Nothing it doesn&apos;t.
          </h2>
          <p className="mt-3 max-w-2xl text-muted-foreground">
            Designed for the gym floor: big buttons, numbers you can read at a glance, and no feeds
            or streak shaming.
          </p>
          <ul className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map(({ icon: Icon, title, body }) => (
              <li key={title} className="rounded-xl border bg-background p-6">
                <div className="mb-4 flex size-10 items-center justify-center rounded-lg bg-primary/10">
                  <Icon className="size-5 text-primary" aria-hidden="true" />
                </div>
                <h3 className="font-semibold">{title}</h3>
                <p className="mt-2 text-sm text-muted-foreground">{body}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* How it works */}
      <section id="how-it-works" className="scroll-mt-20 border-t">
        <div className="mx-auto w-full max-w-6xl px-4 py-16 md:px-6 md:py-24">
          <h2 className="text-3xl font-bold">How it works</h2>
          <ol className="mt-10 grid gap-8 md:grid-cols-3">
            {STEPS.map((step, i) => (
              <li key={step.title}>
                <span className="flex size-10 items-center justify-center rounded-full border-2 border-primary font-bold text-primary tabular-nums">
                  {i + 1}
                </span>
                <h3 className="mt-4 text-lg font-semibold">{step.title}</h3>
                <p className="mt-2 text-muted-foreground">{step.body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* The rules */}
      <section id="suggestions" className="scroll-mt-20 border-t bg-card">
        <div className="mx-auto grid w-full max-w-6xl gap-10 px-4 py-16 md:grid-cols-[2fr_3fr] md:px-6 md:py-24">
          <div>
            <h2 className="text-3xl font-bold">Suggestions with no black box</h2>
            <p className="mt-3 text-muted-foreground">
              AuraFit uses double progression, a simple method coaches have used for decades. The
              rules are fixed and visible, so you always know why a number changed. It&apos;s a
              suggestion: you can always type your own.
            </p>
          </div>
          <div className="overflow-hidden rounded-xl border bg-background">
            <table className="w-full text-left text-sm">
              <caption className="sr-only">Progression rules</caption>
              <thead className="bg-muted text-muted-foreground">
                <tr>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Last session
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Next session
                  </th>
                </tr>
              </thead>
              <tbody>
                {RULES.map((rule) => (
                  <tr key={rule.when} className="border-t">
                    <td className="px-4 py-3">{rule.when}</td>
                    <td className="px-4 py-3 font-medium">{rule.then}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Call to action */}
      <section className="border-t">
        <div className="mx-auto flex w-full max-w-6xl flex-col items-start gap-6 px-4 py-16 md:flex-row md:items-center md:justify-between md:px-6">
          <div>
            <h2 className="text-3xl font-bold">Your next session, planned.</h2>
            <p className="mt-2 text-muted-foreground">
              Set up your first routine in a couple of minutes.
            </p>
          </div>
          <Button size="lg" asChild>
            <Link href="/signup">
              <ListChecks data-icon="inline-start" aria-hidden="true" />
              Get started
            </Link>
          </Button>
        </div>
      </section>
    </>
  );
}

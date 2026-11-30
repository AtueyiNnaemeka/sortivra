import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowLeft, ArrowRight, Building2, Home, Laptop } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { useNavigate } from "react-router-dom";
import { z } from "zod";
import { useFiltersMeta, useStoreProfile } from "../api/hooks";
import { ChipInput } from "../components/ChipInput";
import { CvDropzone } from "../components/CvDropzone";
import { titleCase } from "../lib/format";
import { loadDraft, saveDraft, type Draft } from "../state/profile";
import styles from "./Start.module.css";

// Mirrors ProfileInput / RecommendationInput limits in backend/src/sortivra/api/schemas.py.
const schema = z
  .object({
    skills: z.array(z.string().min(1).max(80)).max(60, "Keep it to 60 skills or fewer"),
    experience_years: z.number({ invalid_type_error: "Enter a number of years" }).min(0, "Years cannot be negative").max(60, "Use 60 years or fewer"),
    target_roles: z.array(z.string().min(1).max(120)).max(20, "Keep it to 20 roles or fewer"),
    summary: z.string().max(1000, "Keep the summary under 1,000 characters"),
    preferred_locations: z.array(z.string()).max(20, "Pick 20 cities or fewer"),
    preferred_work_modes: z.array(z.enum(["onsite", "hybrid", "remote"])),
    k: z.number().int().min(1, "Show at least 1 job").max(50, "Show at most 50 jobs"),
    consent: z.boolean(),
  })
  .refine((d) => d.skills.length > 0 || d.target_roles.length > 0, {
    path: ["target_roles"],
    message: "Add at least one skill (step 1) or one target role, so there is something to search with.",
  });

type Form = z.infer<typeof schema>;

const STEPS = [
  { title: "Skills", fields: ["skills"] as const },
  { title: "Experience and roles", fields: ["experience_years", "target_roles", "summary"] as const },
  { title: "Preferences", fields: ["preferred_locations", "preferred_work_modes", "k", "consent"] as const },
];

const MODES = [
  { value: "onsite", label: "On-site", icon: Building2 },
  { value: "hybrid", label: "Hybrid", icon: Laptop },
  { value: "remote", label: "Remote", icon: Home },
] as const;

const K_OPTIONS = [5, 10, 20, 50];

export function Start() {
  const navigate = useNavigate();
  const draft = useMemo(loadDraft, []);
  const [step, setStep] = useState(0);
  const meta = useFiltersMeta();
  const store = useStoreProfile();
  const { control, handleSubmit, trigger, setFocus, watch, setValue, getValues, getFieldState, register, formState } = useForm<Form>({
    resolver: zodResolver(schema),
    defaultValues: {
      skills: draft.skills,
      experience_years: draft.experience_years ?? 0,
      target_roles: draft.target_roles,
      summary: draft.summary ?? "",
      preferred_locations: draft.preferred_locations,
      preferred_work_modes: draft.preferred_work_modes,
      k: draft.k,
      consent: draft.consent,
    },
    shouldFocusError: true,
  });
  const errors = formState.errors;

  // keep the draft in sessionStorage as the user types, so Back, refresh and "Edit profile" all keep it
  useEffect(() => {
    const sub = watch((values) => saveDraft({ ...loadDraft(), ...(values as Partial<Draft>) }));
    return () => sub.unsubscribe();
  }, [watch]);

  useEffect(() => {
    document.getElementById("step-heading")?.focus();
  }, [step]);

  const next = async () => {
    const fields = [...STEPS[step].fields];
    const ok = await trigger(fields as (keyof Form)[], { shouldFocus: false });
    if (!ok) {
      // PRD 4.3: focus moves to the first invalid field
      const first = fields.find((f) => getFieldState(f as keyof Form).error);
      setFocus((first ?? fields[0]) as keyof Form);
      return;
    }
    setStep((s) => Math.min(2, s + 1));
  };

  const submit = handleSubmit(async (values) => {
    const current = loadDraft();
    const profile = {
      skills: values.skills,
      experience_years: values.experience_years,
      target_roles: values.target_roles,
      preferred_locations: values.preferred_locations,
      preferred_work_modes: values.preferred_work_modes,
      summary: values.summary.trim() || null,
    };
    try {
      const stored = await store.mutateAsync({ ...profile, consent_stored: values.consent, candidate_id: current.candidate_id });
      saveDraft({ ...current, ...values, candidate_id: stored.candidate_id });
      navigate("/matching");
    } catch {
      /* the error is shown below the button */
    }
  }, (invalid) => {
    // a refine error on target_roles lives on step 2
    if (invalid.target_roles || invalid.experience_years || invalid.summary) setStep(1);
    else if (invalid.skills) setStep(0);
  });

  const locationOptions = useMemo(
    () => (meta.data?.locations ?? []).map((facet) => ({ value: facet.value, label: titleCase(facet.value) })),
    [meta.data],
  );
  const years = watch("experience_years");

  return (
    <div className={styles.wrap}>
      <div className={`page ${styles.layout}`}>
        <aside className={styles.intro}>
          <p className="eyebrow">Build your profile</p>
          <h1>Tell the index what you bring.</h1>
          <p>Three short steps. Nothing is stored on the server unless you tick the box on step 3.</p>
          <ol className={styles.stepper} aria-label="Progress">
            {STEPS.map((s, i) => (
              <li key={s.title} data-state={i < step ? "done" : i === step ? "current" : "todo"} aria-current={i === step ? "step" : undefined}>
                <span className={styles.stepNo}>{i + 1}</span>
                <span>{s.title}</span>
              </li>
            ))}
          </ol>
        </aside>

        <form className={`card ${styles.form}`} onSubmit={submit} noValidate>
          <p className={styles.stepCount}>
            Step {step + 1} of 3
          </p>
          <h2 id="step-heading" tabIndex={-1}>
            {STEPS[step].title}
          </h2>

          {step === 0 && (
            <div className={styles.split}>
              <CvDropzone
                onParsed={(result) => {
                  const merged = [...new Set([...getValues("skills"), ...result.skills])].slice(0, 60);
                  setValue("skills", merged, { shouldDirty: true });
                  if (result.years_estimate != null) setValue("experience_years", Math.min(60, result.years_estimate));
                }}
                onTypeInstead={() => setFocus("skills")}
              />
              <div className={styles.or} aria-hidden="true">
                or
              </div>
              <Controller
                control={control}
                name="skills"
                render={({ field }) => (
                  <ChipInput
                    ref={field.ref}
                    label="Type your skills"
                    hint="Start typing for suggestions. Paste a comma-separated list to add many at once."
                    placeholder="python, sql, excel…"
                    values={field.value}
                    onChange={field.onChange}
                    source={{ kind: "skills" }}
                    max={60}
                    error={errors.skills?.message}
                  />
                )}
              />
            </div>
          )}

          {step === 1 && (
            <div className={styles.stack}>
              <div className="field">
                <label className="field-label" htmlFor="years">
                  Years of experience: <strong className={styles.years}>{years === 0 ? "none yet" : `${years} year${years === 1 ? "" : "s"}`}</strong>
                </label>
                <input
                  id="years"
                  type="range"
                  min={0}
                  max={30}
                  step={0.5}
                  className={styles.slider}
                  style={{ ["--fill" as string]: `${(Math.min(30, years) / 30) * 100}%` }}
                  aria-invalid={Boolean(errors.experience_years)}
                  {...register("experience_years", { valueAsNumber: true })}
                />
                <div className={styles.sliderScale} aria-hidden="true">
                  <span>0</span>
                  <span>10</span>
                  <span>20</span>
                  <span>30+</span>
                </div>
                {errors.experience_years && <p className="field-error">{errors.experience_years.message}</p>}
              </div>
              <Controller
                control={control}
                name="target_roles"
                render={({ field }) => (
                  <ChipInput
                    ref={field.ref}
                    label="Target roles"
                    hint="Suggestions come from real job titles in the index."
                    placeholder="Data Engineer, Kế toán…"
                    values={field.value}
                    onChange={field.onChange}
                    source={{ kind: "titles" }}
                    max={20}
                    error={errors.target_roles?.message}
                  />
                )}
              />
              <div className="field">
                <label className="field-label" htmlFor="summary">
                  Short summary <span className="field-hint">(optional)</span>
                </label>
                <p className="field-hint" id="summary-hint">
                  A sentence or two about what you do. It feeds the semantic part of the score.
                </p>
                <textarea
                  id="summary"
                  className="input"
                  maxLength={1000}
                  aria-describedby="summary-hint"
                  aria-invalid={Boolean(errors.summary)}
                  placeholder="I build data pipelines in Python and SQL…"
                  {...register("summary")}
                />
                {errors.summary && <p className="field-error">{errors.summary.message}</p>}
              </div>
            </div>
          )}

          {step === 2 && (
            <div className={styles.stack}>
              <Controller
                control={control}
                name="preferred_locations"
                render={({ field }) => (
                  <ChipInput
                    ref={field.ref}
                    label="Cities"
                    hint={meta.isError ? "City list unavailable right now; you can skip this." : "Leave empty to consider every city."}
                    placeholder="Hà Nội, Hồ Chí Minh…"
                    values={field.value}
                    onChange={field.onChange}
                    source={{ options: locationOptions }}
                    display={titleCase}
                    allowFree={false}
                    max={20}
                    error={errors.preferred_locations?.message}
                  />
                )}
              />
              <Controller
                control={control}
                name="preferred_work_modes"
                render={({ field }) => (
                  <fieldset className={styles.fieldset}>
                    <legend className="field-label">Work mode</legend>
                    <p className="field-hint">Pick any that suit you, or none.</p>
                    <div className={styles.toggles}>
                      {MODES.map(({ value, label, icon: Icon }) => {
                        const on = field.value.includes(value);
                        return (
                          <button
                            key={value}
                            type="button"
                            ref={value === "onsite" ? field.ref : undefined}
                            className={styles.toggle}
                            aria-pressed={on}
                            onClick={() => field.onChange(on ? field.value.filter((v) => v !== value) : [...field.value, value])}
                          >
                            <Icon size={18} aria-hidden="true" /> {label}
                          </button>
                        );
                      })}
                    </div>
                  </fieldset>
                )}
              />
              <Controller
                control={control}
                name="k"
                render={({ field }) => (
                  <fieldset className={styles.fieldset}>
                    <legend className="field-label">How many matches?</legend>
                    <div className={styles.segmented} role="radiogroup" aria-label="Number of matches">
                      {K_OPTIONS.map((k) => (
                        <label key={k} data-on={field.value === k}>
                          <input type="radio" name="k" value={k} checked={field.value === k} onChange={() => field.onChange(k)} ref={k === 10 ? field.ref : undefined} />
                          Top {k}
                        </label>
                      ))}
                    </div>
                    {errors.k && <p className="field-error">{errors.k.message}</p>}
                  </fieldset>
                )}
              />
              <label className={styles.consent}>
                <input type="checkbox" {...register("consent")} />
                <span>
                  <strong>Store my profile on the server</strong>
                  <span className="field-hint">
                    Off by default. When off, your profile is kept in memory for this session only and never written to the database.
                  </span>
                </span>
              </label>
            </div>
          )}

          <div className={styles.actions}>
            {step > 0 ? (
              <button type="button" className="btn btn-secondary" onClick={() => setStep((s) => s - 1)}>
                <ArrowLeft size={18} aria-hidden="true" /> Back
              </button>
            ) : (
              <span />
            )}
            {step < 2 ? (
              // distinct keys: reusing one <button> and flipping its type mid-click would submit the form early
              <button key="next" type="button" className="btn" onClick={next}>
                Next <ArrowRight size={18} aria-hidden="true" />
              </button>
            ) : (
              <button key="submit" type="submit" className="btn btn-accent btn-lg" disabled={store.isPending}>
                {store.isPending ? "Saving…" : "Show my matches"} <ArrowRight size={18} aria-hidden="true" />
              </button>
            )}
          </div>
          {store.isError && (
            <p className="field-error" role="alert">
              {store.error.message}. Your answers are kept; try again in a moment.
            </p>
          )}
        </form>
      </div>
    </div>
  );
}

import { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  Clapperboard,
  Download,
  Film,
  Image,
  Loader2,
  PlayCircle,
  RefreshCw,
  Sparkles,
  UploadCloud,
  Wand2,
} from "lucide-react";
import type { Generation } from "../types";
import { generationDisplayTitle } from "../lib/format";
import { listTheaterJobs, startTheaterJobFromUpload, startTheaterJobFromUrl } from "./theaterApi";
import type { TheaterImageQuality, TheaterJob, TheaterOrientation, TheaterSceneCount, TheaterStyleId } from "./types";
import {
  DEFAULT_THEATER_SCENE_COUNT,
  DEFAULT_THEATER_STYLE,
  THEATER_SCENE_COUNT_OPTIONS,
  THEATER_STYLE_OPTIONS,
  theaterStyleById,
} from "../../shared/theaterSpec";

type TheaterModeProps = {
  generations: Generation[];
  openAiConfigured: boolean;
};

type SourceMode = "generation" | "upload";

export function resolveSelectedGenerationId(generations: Generation[], selectedGenerationId: string) {
  if (!generations.length) return "";
  if (generations.some((generation) => generation.id === selectedGenerationId)) return selectedGenerationId;
  return generations[0].id;
}

export function TheaterMode({ generations, openAiConfigured }: TheaterModeProps) {
  const [jobs, setJobs] = useState<TheaterJob[]>([]);
  const [jobsLoading, setJobsLoading] = useState(true);
  const [jobsError, setJobsError] = useState("");
  const [sourceMode, setSourceMode] = useState<SourceMode>("generation");
  const [selectedGenerationId, setSelectedGenerationId] = useState("");
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadTitle, setUploadTitle] = useState("");
  const [orientation, setOrientation] = useState<TheaterOrientation>("landscape");
  const [imageQuality, setImageQuality] = useState<TheaterImageQuality>("medium");
  const [theaterStyle, setTheaterStyle] = useState<TheaterStyleId>(DEFAULT_THEATER_STYLE);
  const [sceneCount, setSceneCount] = useState<TheaterSceneCount>(DEFAULT_THEATER_SCENE_COUNT);
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState("");
  const [previewJobId, setPreviewJobId] = useState("");

  useEffect(() => {
    void refreshJobs();
  }, []);

  useEffect(() => {
    const resolved = resolveSelectedGenerationId(generations, selectedGenerationId);
    if (resolved !== selectedGenerationId) setSelectedGenerationId(resolved);
  }, [generations, selectedGenerationId]);

  useEffect(() => {
    const active = jobs.some((job) => job.status === "queued" || job.status === "processing");
    if (!active) return;
    const timer = window.setInterval(() => {
      void refreshJobs(false);
    }, 1800);
    return () => window.clearInterval(timer);
  }, [jobs]);

  const selectedGeneration = useMemo(
    () => generations.find((generation) => generation.id === selectedGenerationId) || generations[0] || null,
    [generations, selectedGenerationId],
  );

  const previewJob = useMemo(() => {
    if (previewJobId) return jobs.find((job) => job.id === previewJobId) || null;
    return jobs.find((job) => job.status === "complete") || jobs[0] || null;
  }, [jobs, previewJobId]);

  const completedJobs = jobs.filter((job) => job.status === "complete").length;
  const activeJobs = jobs.filter((job) => job.status === "queued" || job.status === "processing").length;
  const canStart =
    openAiConfigured &&
    !starting &&
    (sourceMode === "generation" ? Boolean(selectedGeneration?.audio.url) : Boolean(uploadFile));

  async function refreshJobs(showLoading = true) {
    if (showLoading) setJobsLoading(true);
    setJobsError("");
    try {
      const result = await listTheaterJobs();
      setJobs(result.jobs || []);
    } catch (error) {
      setJobsError(error instanceof Error ? error.message : "Could not load theater jobs.");
    } finally {
      if (showLoading) setJobsLoading(false);
    }
  }

  async function startJob() {
    if (!openAiConfigured) {
      setStartError("OPENAI_API_KEY is missing. Add it to .env.local, then restart the app.");
      return;
    }

    setStarting(true);
    setStartError("");
    try {
      const job =
        sourceMode === "generation"
          ? await startTheaterJobFromUrl({
              audioUrl: selectedGeneration?.audio.url || "",
              title: selectedGeneration ? generationDisplayTitle(selectedGeneration.title, selectedGeneration.prompt) : "Theater Export",
              prompt: selectedGeneration?.prompt || "",
              orientation,
              imageQuality,
              theaterStyle,
              sceneCount,
            })
          : await startTheaterJobFromUpload({
              audio: uploadFile!,
              title: uploadTitle.trim() || uploadFile?.name || "Uploaded Audio",
              prompt: uploadTitle.trim(),
              orientation,
              imageQuality,
              theaterStyle,
              sceneCount,
            });

      setPreviewJobId(job.id);
      setJobs((current) => [job, ...current.filter((item) => item.id !== job.id)]);
      void refreshJobs(false);
    } catch (error) {
      setStartError(error instanceof Error ? error.message : "Could not start theater export.");
    } finally {
      setStarting(false);
    }
  }

  return (
    <div className="theater-page">
      <section className="theater-hero">
        <div className="theater-hero-copy">
          <span className="theater-eyebrow">
            <Clapperboard size={17} /> Theater Mode
          </span>
          <h2>Turn your audio scenes into captioned story videos.</h2>
          <p>
            Whisper timestamps drive the captions, GPT Image creates your selected story beats, and FFmpeg exports a local MP4 you can watch inside the app.
          </p>
        </div>
        <div className="theater-stats" aria-label="Theater job stats">
          <div>
            <strong>{jobs.length}</strong>
            <span>Total</span>
          </div>
          <div>
            <strong>{activeJobs}</strong>
            <span>Rendering</span>
          </div>
          <div>
            <strong>{completedJobs}</strong>
            <span>Ready</span>
          </div>
        </div>
      </section>

      <div className="theater-grid">
        <section className="theater-card theater-control-card" aria-label="Create a theater video">
          <div className="theater-card-head">
            <div>
              <h3>Create video</h3>
              <p>Pick a saved audio generation or upload any supported audio file.</p>
            </div>
            {starting ? <Loader2 className="spin" size={20} /> : <Wand2 size={20} />}
          </div>

          {!openAiConfigured ? (
            <div className="theater-warning">
              <AlertCircle size={17} /> OPENAI_API_KEY is required for captions and image generation.
            </div>
          ) : null}

          <div className="theater-source-tabs" role="group" aria-label="Audio source">
            <button className={sourceMode === "generation" ? "selected" : ""} type="button" onClick={() => setSourceMode("generation")}>
              <Sparkles size={15} /> Saved audio
            </button>
            <button className={sourceMode === "upload" ? "selected" : ""} type="button" onClick={() => setSourceMode("upload")}>
              <UploadCloud size={15} /> Upload audio
            </button>
          </div>

          {sourceMode === "generation" ? (
            <label className="theater-field" htmlFor="theater-saved-generation">
              <span>Saved generation</span>
              <select
                id="theater-saved-generation"
                aria-label="Saved generation"
                value={selectedGenerationId}
                onChange={(event) => setSelectedGenerationId(event.target.value)}
                disabled={!generations.length}
              >
                {generations.length ? (
                  generations.map((generation) => (
                    <option key={generation.id} value={generation.id}>
                      {generationDisplayTitle(generation.title, generation.prompt)} · {formatDate(generation.createdAt)}
                    </option>
                  ))
                ) : (
                  <option>No saved audio yet</option>
                )}
              </select>
            </label>
          ) : (
            <div className="theater-upload-box">
              <input
                id="theater-audio-upload"
                className="file-input"
                type="file"
                accept=".flac,.mp3,.mp4,.mpeg,.mpga,.m4a,.ogg,.wav,.webm,audio/*,video/mp4,video/webm"
                onChange={(event) => setUploadFile(event.currentTarget.files?.[0] || null)}
              />
              <label className="theater-upload-button" htmlFor="theater-audio-upload">
                <UploadCloud size={17} /> {uploadFile ? "Change file" : "Choose audio"}
              </label>
              <span>{uploadFile ? uploadFile.name : "No file selected"}</span>
              <label className="theater-field compact">
                <span>Title</span>
                <input
                  aria-label="Theater upload title"
                  value={uploadTitle}
                  onChange={(event) => setUploadTitle(event.target.value)}
                  placeholder="My story video"
                />
              </label>
            </div>
          )}

          <div className="theater-option-row">
            <label className="theater-field" htmlFor="theater-format">
              <span>Format</span>
              <select
                id="theater-format"
                aria-label="Format"
                value={orientation}
                onChange={(event) => setOrientation(event.target.value as TheaterOrientation)}
              >
                <option value="landscape">Landscape · 16:9</option>
                <option value="portrait">Portrait · 9:16</option>
              </select>
            </label>
            <label className="theater-field" htmlFor="theater-image-quality">
              <span>Image quality</span>
              <select
                id="theater-image-quality"
                aria-label="Image quality"
                value={imageQuality}
                onChange={(event) => setImageQuality(event.target.value as TheaterImageQuality)}
              >
                <option value="low">Low · fastest</option>
                <option value="medium">Medium · balanced</option>
                <option value="high">High · polished</option>
              </select>
            </label>
            <label className="theater-field" htmlFor="theater-photo-count">
              <span>Photos</span>
              <select
                id="theater-photo-count"
                aria-label="Photos"
                value={sceneCount}
                onChange={(event) => setSceneCount(Number(event.target.value) as TheaterSceneCount)}
              >
                {THEATER_SCENE_COUNT_OPTIONS.map((count) => (
                  <option key={count} value={count}>
                    {count} photos
                  </option>
                ))}
              </select>
            </label>
            <label className="theater-field" htmlFor="theater-photo-style">
              <span>Photo style</span>
              <select
                id="theater-photo-style"
                aria-label="Photo style"
                value={theaterStyle}
                onChange={(event) => setTheaterStyle(event.target.value as TheaterStyleId)}
              >
                {THEATER_STYLE_OPTIONS.map((style) => (
                  <option key={style.id} value={style.id}>
                    {style.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {startError ? (
            <div className="theater-error">
              <AlertCircle size={16} /> {startError}
            </div>
          ) : null}

          <button className="theater-start-button" type="button" disabled={!canStart} onClick={() => void startJob()}>
            {starting ? <Loader2 className="spin" size={18} /> : <Clapperboard size={18} />}
            {starting ? "Starting export" : "Create theater video"}
          </button>
        </section>

        <section className="theater-card theater-preview-card" aria-label="Theater preview">
          <div className="theater-card-head">
            <div>
              <h3>Preview</h3>
              <p>{previewJob ? theaterJobTitle(previewJob) : "Your finished videos appear here."}</p>
            </div>
            <Film size={20} />
          </div>

          {previewJob?.videoUrl ? (
            <video key={previewJob.id} src={previewJob.videoUrl} controls playsInline preload="metadata" />
          ) : previewJob ? (
            <div className={`theater-render-state ${previewJob.status}`}>
              <div className="theater-orb" aria-hidden="true" />
              <strong>{previewJob.status === "failed" ? "Export failed" : previewJob.stage}</strong>
              <span>{previewJob.status === "failed" ? previewJob.error : `${previewJob.progress}% complete`}</span>
              <ProgressBar value={previewJob.progress} />
            </div>
          ) : (
            <div className="theater-empty-preview">
              <PlayCircle size={38} />
              <span>Create a video to preview it here.</span>
            </div>
          )}

          {previewJob?.images.length ? (
            <div className="theater-preview-strip">
              {previewJob.images.map((image) => (
                <img key={image.index} src={image.url} alt={`Scene ${image.index}`} loading="lazy" />
              ))}
            </div>
          ) : null}
        </section>
      </div>

      <section className="theater-card theater-library" aria-label="Theater video library">
        <div className="theater-card-head">
          <div>
            <h3>Video library</h3>
            <p>Everything is saved locally under <code>data/theater</code>.</p>
          </div>
          <button className="theater-refresh" type="button" onClick={() => void refreshJobs()}>
            {jobsLoading ? <Loader2 className="spin" size={16} /> : <RefreshCw size={16} />} Refresh
          </button>
        </div>

        {jobsError ? (
          <div className="theater-error">
            <AlertCircle size={16} /> {jobsError}
          </div>
        ) : null}

        {jobs.length ? (
          <div className="theater-job-list">
            {jobs.map((job) => (
              <article key={job.id} className={`theater-job ${job.status}`}>
                <button className="theater-job-main" type="button" onClick={() => setPreviewJobId(job.id)}>
                  <div className="theater-job-thumb-grid">
                    {job.images.length ? (
                      job.images.slice(0, 5).map((image) => <img key={image.index} src={image.url} alt="" loading="lazy" />)
                    ) : (
                      <Image size={28} />
                    )}
                  </div>
                  <div>
                    <strong>{theaterJobTitle(job)}</strong>
                    <span>
                      {formatDate(job.createdAt)} · {job.orientation} · {styleLabel(job.theaterStyle)} · {formatSeconds(job.duration)}
                      {" · "}
                      {job.sceneCount} photos
                    </span>
                    <p>{job.status === "failed" ? job.error : job.stage}</p>
                    {job.status !== "complete" ? <ProgressBar value={job.progress} /> : null}
                  </div>
                </button>

                <div className="theater-job-actions">
                  {job.videoUrl ? (
                    <>
                      <button type="button" onClick={() => setPreviewJobId(job.id)} title="Preview">
                        <PlayCircle size={17} />
                      </button>
                      <a href={job.videoUrl} download={`${safeFileName(theaterJobTitle(job))}.mp4`} title="Download video">
                        <Download size={17} />
                      </a>
                    </>
                  ) : job.status === "failed" ? (
                    <AlertCircle size={18} />
                  ) : (
                    <Loader2 className="spin" size={18} />
                  )}
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="theater-empty-library">
            <Clapperboard size={32} />
            <strong>No theater videos yet</strong>
            <span>Create one from a saved audio generation or upload a local audio file.</span>
          </div>
        )}
      </section>
    </div>
  );
}

function ProgressBar({ value }: { value: number }) {
  const safe = Math.max(0, Math.min(100, Number.isFinite(value) ? value : 0));
  return (
    <div className="theater-progress" aria-label={`${safe}% complete`}>
      <span style={{ width: `${safe}%` }} />
    </div>
  );
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(value));
}

function formatSeconds(value?: number) {
  if (!value || !Number.isFinite(value)) return "duration pending";
  const minutes = Math.floor(value / 60);
  const seconds = Math.round(value % 60);
  return minutes ? `${minutes}m ${seconds}s` : `${seconds}s`;
}

function styleLabel(value: TheaterStyleId) {
  return theaterStyleById(value).label;
}

function theaterJobTitle(job: TheaterJob) {
  return generationDisplayTitle(job.title, job.prompt);
}

function safeFileName(value: string) {
  return value.replace(/[^a-z0-9-_]+/gi, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "theater-video";
}

export default TheaterMode;

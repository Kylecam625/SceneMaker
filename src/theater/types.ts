import type { TheaterSceneCount, TheaterStyleId } from "../../shared/theaterSpec";

export type TheaterOrientation = "landscape" | "portrait";
export type TheaterImageQuality = "low" | "medium" | "high";
export type TheaterJobStatus = "queued" | "processing" | "complete" | "failed";
export type { TheaterSceneCount, TheaterStyleId };

export type TheaterJobImage = {
  index: number;
  prompt: string;
  start: number;
  end: number;
  url: string;
};

export type TheaterJob = {
  id: string;
  title: string;
  prompt: string;
  createdAt: string;
  updatedAt: string;
  status: TheaterJobStatus;
  stage: string;
  progress: number;
  orientation: TheaterOrientation;
  imageQuality: TheaterImageQuality;
  theaterStyle: TheaterStyleId;
  sceneCount: TheaterSceneCount;
  duration?: number;
  error?: string;
  videoUrl?: string;
  imageUrls: string[];
  images: TheaterJobImage[];
};

export type StartTheaterFromUrlInput = {
  audioUrl: string;
  title: string;
  prompt?: string;
  orientation: TheaterOrientation;
  imageQuality: TheaterImageQuality;
  theaterStyle: TheaterStyleId;
  sceneCount: TheaterSceneCount;
};

export type StartTheaterFromUploadInput = {
  audio: File;
  title: string;
  prompt?: string;
  orientation: TheaterOrientation;
  imageQuality: TheaterImageQuality;
  theaterStyle: TheaterStyleId;
  sceneCount: TheaterSceneCount;
};

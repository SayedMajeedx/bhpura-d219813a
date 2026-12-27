import { captureBrowserError } from "./browser-error-client";

export function reportAppError(error: unknown) {
  captureBrowserError(error, "boundary");
}

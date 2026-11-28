# Personal Account Final Deployment & Continuous Deployment Plan

**Status:** `DONE` *(Deployed to permanent personal Cloud Run URL: `https://sketch-to-play-1097141934092.asia-south1.run.app` on project `gen-lang-client-0501598664` linked to `GDP Event Credit: Gemini 4 Sprints`!)*

> [!IMPORTANT]
> **CRITICAL FINAL DEPLOYMENT RULE:**
> - The temporary lab account (`devstar3942@gcplab.me` / `geminisprints26blr-3942`) and its Cloud Run service get **deleted tomorrow** after the hackathon.
> - **Your final Cloud Run deployment MUST be hosted on your personal Google Cloud account** (linked to **`GDP Event Credit: Gemini 4 Sprints`**) so your submitted live URL stays alive for judging!
> - **API Key Strategy (`env.yaml`):**
>   1. Keep the temporary Sprints key as `GEMINI_API_KEY` (Cloud Run on your personal account CAN call AI Studio using the temp key while the temp key is still active — giving full Gemini 4 Hydrogen, Neon, Decision 1, Image, Omni & TTS!).
>   2. **Also** create an AI Studio key on your **personal Google account** (`aistudio.google.com/apikey`) and add it as `GEMINI_API_KEY_BACKUP` in `env.yaml` (never commit `env.yaml`). The moment the temporary lab key is deleted tomorrow, `lib/gemini.js` automatically fails over to `GEMINI_API_KEY_BACKUP` (`gemini-3.5-flash-lite` / `gemini-3.1-flash-lite`) with zero downtime!
> - **Expected Deploy Time:** ~2 min for `gcloud auth login` + API enablement, plus **~3–5 minutes** for the first `gcloud run deploy` on the personal project (~1.5–2.5 min on subsequent deploys).

---

## Automated Execution Steps (For Agent After `2026-11-28T11:00:00+05:30`)

1. **Verify Local Time & Status:**
   - Confirm current local time is `>= 2026-11-28T11:00:00+05:30` and `Status` above is still `PENDING`. If `DONE`, stop.

2. **Switch to Personal Google Account & Link `GDP Event Credit: Gemini 4 Sprints` Billing:**
   - Run `gcloud auth list --quiet`.
   - If active account is still the temporary hackathon account (`devstar3942@gcplab.me`), ask the user to complete `gcloud auth login` in the browser for her **personal Google account** where **`GDP Event Credit: Gemini 4 Sprints`** was claimed.
   - List billing accounts (`gcloud billing accounts list --quiet`) and select/create the permanent project (e.g., `sketch-to-play-prod`), then link it to **`GDP Event Credit: Gemini 4 Sprints`**:
     ```powershell
     gcloud config set project <PROJECT_ID> --quiet
     gcloud billing projects link <PROJECT_ID> --billing-account=<BILLING_ACCOUNT_ID> --quiet
     ```

3. **Enable Required APIs (`--quiet`):**
   ```powershell
   gcloud services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com secretmanager.googleapis.com --quiet
   ```

4. **Ensure GitHub Repo (`kuheli7/sketch-to-play`) Is Pushed & Clean:**
   - Run the leaked-key grep check from [HANDOVER.md](./HANDOVER.md) (must return nothing) and confirm `.env` and `env.yaml` are untracked.
   - Switch `gh auth switch -u kuheli7` and push `main` if not already pushed (`gh repo create sketch-to-play --public --source=. --push` or `git push origin main`).

5. **Add `cloudbuild.yaml` & Connect Cloud Run Continuous Deployment:**
   - Create `cloudbuild.yaml` deploying `sketch-to-play` to `asia-south1` from source/buildpacks on every push to `main`:
     - Build image with Cloud Build / Buildpacks (`gcr.io/k8s-skaffold/pack` or Dockerfile) and deploy `gcloud run deploy sketch-to-play --image ... --region asia-south1 --allow-unauthenticated`.
   - Store `GEMINI_API_KEY` (from the user's AI Studio key on that project) once in Cloud Run env vars / Secret Manager (never in Git or `cloudbuild.yaml`).
   - Connect the GitHub `kuheli7/sketch-to-play` `main` branch trigger (`gcloud builds triggers create github ...` or via Cloud Run Console Continuous Deployment wizard if GitHub OAuth app needs one-time browser authorization).

6. **Verify & Mark Complete:**
   - Push a small commit to `main` (or run the trigger), verify the live Cloud Run URL responds `200` on `/` and `/api/samples`, update `README.md` with the permanent URL, and change `Status` at the top of this file from `PENDING` to `DONE`.

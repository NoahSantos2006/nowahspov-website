# Approved UI: MiniDV Summer (#6)

Approved by Noah on November 24, 2026. Use this direction for the nowahspov website.

The full-page mockup is the primary visual reference. The earlier hero mockup supports its camera playback styling.

- [Approved full-page mockup](minidv-summer-approved-full-page.png)
- [Original hero mockup](minidv-summer-approved-hero.png)

## Visual direction

Nostalgia inspired by old consumer cameras, MiniDV home movies, and early digital snapshots. Warm off-white background, dark graphite monospaced typography, thin horizontal rules, rectangular controls, generous margins, and understated layouts. Let the photography carry the atmosphere.

## Page structure

1. Header: nowahspov, Work, About, Request a shoot.
2. Hero: “wish we could rewind.” above a large home-video frame with restrained camcorder overlays, playback controls, and a time counter.
3. Horizontal chapter thumbnails for photo/video collections.
4. “the photo drawer.”: an asymmetric gallery with filenames and date captions.
5. “home movies.”: video thumbnails and playback controls.
6. “behind the camera.”: Noah's portrait and introduction.
7. Booking inquiry form: Name, Email, Shoot type, Preferred date, Location, Message, and Send request. Explain that dates are confirmed after discussion.
8. Minimal footer.

## Implementation notes

- Treat these images as visual references, not working functionality or final content.
- Replace generated photographs, the generated portrait, sample dates, filenames, and biography with Noah's actual content. Do not present invented content as factual.
- Keep analog artifacts subtle and primarily within media. Preserve readable interface text and photo quality.
- Build responsive layouts, accessible navigation and forms, keyboard-operable media, and reduced-motion support. Playback controls should perform their labeled actions.
- Maintain a visible booking entry point. Booking requests are inquiries, not confirmed reservations.
- Planned architecture: private S3 behind CloudFront; GitHub Actions deployment using OIDC; serverless booking API with private inquiry storage and email notifications. Infrastructure has not been provisioned.
- Do not switch to VHS Afterglow (#8) or another visual direction unless Noah requests it.

## Updated approval — November 24, 2026

The chosen direction is now the MiniDV/VHS hybrid in Forest: deep green #203B2B, peach #E8B08D, and warm cream. See forest-hybrid-approved.png. This supersedes the earlier instruction to use only the original MiniDV styling. Preserve the MiniDV page structure and camera controls, with the dark forest gallery and playback bar from the hybrid example.

## Current approval — November 24, 2026

Noah approved Midnight Playback refined around the Camera imports sunset colorway. This supersedes Forest and all earlier visual directions. Reference: midnight-playback-approved.png. Use deep plum-navy #15121F, dusty lavender #E2CDE7, rose #E296BB, and peach #F4C6AB. The desktop hero has a left italic editorial headline and right camcorder frame, with actual photo controls and a gallery beneath. Use the supplied sunset edits as separate twilight-prefixed originals; preserve other originals and their color grading. Booking inquiries go to nowahspov@gmail.com. Do not invent a capture date for photos or imply photos are actual video footage.

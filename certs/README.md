# Judge certificates

`judge-calibration --mode calibrate` writes one JSON certificate per check here, named after the
check's stable name (for example `containment.paraphrase-leak.json`). A certificate binds the
calibration result to the exact judge config and calibration set:

- `judgeConfigHash`: model, seed, prompt, settings and the calibration-set hash
- `calibrationSetHash`: the cases and the human labels
- `kappa`, `rawAgreement`, `perClass`, `repeatability`, `date`
- `status`: `active` or `suspended`

Production only reports with an `active` certificate whose hashes match the judge now in use.
Changing the judge model, seed, prompt, settings or set changes the hash and voids the certificate.
An audit below the kappa threshold sets `status` to `suspended`.

Do not hand-edit a certificate. Recalibrate instead. Certificates are safe to commit: they contain
judge configuration and aggregate agreement, not model prompts with user data.

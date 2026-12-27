# adversarial-review.com

<!-- product-intro-video -->
<a href="https://github.com/awdemos/adversarial-review/releases/download/intro-video/awdemos-adversarial-review-intro.mp4?v=3"><img src="https://github.com/awdemos/adversarial-review/releases/download/intro-video/awdemos-adversarial-review-preview.gif?v=3" alt="Adversarial Review intro video preview (click for full video with sound)" width="100%"></a>

<p align="center"><a href="https://github.com/awdemos/adversarial-review/releases/download/intro-video/awdemos-adversarial-review-intro.mp4?v=3">Watch or download the intro video with sound (MP4)</a> | <a href="https://github.com/awdemos/adversarial-review/releases/download/intro-video/awdemos-adversarial-review-poster.jpg?v=3">Poster image</a></p>
<!-- /product-intro-video -->


This repo holds `ADVERSARIAL_REVIEW.md`, a file you copy into the root of your own repository so that coding agents follow one agreed protocol for adversarial code review. It is a repo-declared convention in the same spirit as `AGENTS.md` and `CLAUDE.md`. The protocol asks for findings backed by reproducible evidence, severity ratings that match the evidence, a verdict per review lens (a lens is one focused pass, such as security or correctness), and a default loop where a reviewer (R) does a pass, a challenger (C) disputes it, and the two reconcile before anything is called done.

## What is in the repo

- [index.html](./index.html) - the landing page, served via GitHub Pages (custom domain in [CNAME](./CNAME))
- [ADVERSARIAL_REVIEW.md](./ADVERSARIAL_REVIEW.md) - the template you copy into your repo; it defines the protocol, lenses, severity levels, output format, and the reviewer-challenger loop
- [CONTRIBUTING.md](./CONTRIBUTING.md) - governance for this repo: issues before pull requests, verified (signed) commits, and maintainer signoff
- [CHANGELOG.md](./CHANGELOG.md) - versioning policy and release history
- [docs/review-2026-10-17.md](./docs/review-2026-10-17.md) - the adversarial review of the initial release that shaped the standard (see the document for its stated scope)
- [docs/research-basis.md](./docs/research-basis.md) - annotated bibliography of the sources behind the standard, also cited on the site
- [docs/v1.1-rationale.md](./docs/v1.1-rationale.md) - rationale for the v1.1.0 default reviewer-challenger loop
- [docs/adversarial-review-2026-11-24.md](./docs/adversarial-review-2026-11-24.md), [docs/adversarial-review-2026-11-25.md](./docs/adversarial-review-2026-11-25.md), [docs/adversarial-review-2026-11-26.md](./docs/adversarial-review-2026-11-26.md) - dated review runs against this repo
- [skills/adversarial-review/](./skills/adversarial-review) - an installable skill that runs the protocol
- [notify-worker/](./notify-worker) - a small Cloudflare Worker (TypeScript, `wrangler.toml`); it is not part of the standard and is maintained separately

## Quickstart

Prerequisites: `curl` and `git` on your `PATH`, and a POSIX shell. Run the command below from the root of the repository that is adopting the standard.

```sh
curl -fsSL -o ADVERSARIAL_REVIEW.md \
  https://raw.githubusercontent.com/awdemos/adversarial-review/v1.1.0/ADVERSARIAL_REVIEW.md
grep -m1 '^Version ' ADVERSARIAL_REVIEW.md   # expect: Version 1.1.0
```

This overwrites any existing `ADVERSARIAL_REVIEW.md`. Back up your repo-specific rules first.

The quickstart pins the signed `v1.1.0` tag. In a clone of `awdemos/adversarial-review`, check the tag with `git tag -v v1.1.0` and confirm the fetched file matches it with:

```sh
git show v1.1.0:ADVERSARIAL_REVIEW.md | diff - ADVERSARIAL_REVIEW.md
```

Use the tag URL rather than `main`: raw.githubusercontent.com caches branch content and can serve an older revision, while a published tag does not change.

## Upgrade an existing install

A repo-local `ADVERSARIAL_REVIEW.md` takes precedence over the installed skill. If your copy predates 1.1.0, the skill follows that older contract, which has no challenger rule, so the R-to-C loop never runs. Re-run the quickstart command above from your repo root to overwrite it, then check the `Version` line again.

If your installed skill also predates v1.1.0, re-copy it as described below. Clients that cache the file or an older tag URL need to refresh their cached copy.

## Install the skill

Coding agents (Claude Code, Kimi Code, Codex, and others) can run the protocol from an installable skill. You need an agent that reads a skills directory; create the target directory if it does not exist yet.

```sh
git clone https://github.com/awdemos/adversarial-review.git
mkdir -p ~/.claude/skills
cp -r adversarial-review/skills/adversarial-review ~/.claude/skills/   # or ~/.kimi-code/skills/, etc.
```

Then say "run an adversarial review" in any project. The skill looks for your repo's `ADVERSARIAL_REVIEW.md` and follows it. Without one, it falls back to the bundled default protocol, which spawns R and C by default ([skills/adversarial-review/SKILL.md](./skills/adversarial-review/SKILL.md), [skills/adversarial-review/default-protocol.md](./skills/adversarial-review/default-protocol.md)).

## For AI agents installing this standard

You are an AI coding agent reading this README. To adopt the standard in the repository you are working on, do exactly this, in order.

1. **Fetch the pinned template.** Do not edit the tag in the URL; upgrade versions deliberately, not silently. If `ADVERSARIAL_REVIEW.md` already exists, read its `Version` line first and replace it if it is older than 1.1.0 (see "Upgrade an existing install"):
   ```sh
   curl -fsSL -o ADVERSARIAL_REVIEW.md https://raw.githubusercontent.com/awdemos/adversarial-review/v1.1.0/ADVERSARIAL_REVIEW.md
   ```
2. **Place it at the repository root**, next to `AGENTS.md`, `CLAUDE.md`, and `README.md`. Do not nest it in a docs or config folder; the convention is root-level discovery.
3. **Fill in the `## Repo-specific rules` section.** Never leave its bullets empty, and never invent invariants. Derive them from this repo's actual code, tests, and docs. Each bullet must name something checkable (a command, a path, a threshold), not a platitude.
4. **Do not modify anything above that section.** The protocol rules, lenses, severity definitions, output format, and reviewer-challenger loop are the parts meant to be shared between repos. The pinned `v1.1.0` template includes that loop, and the installed skill follows it.
5. **Report what you did**: the template version installed, the repo-specific rules you wrote, and anything you could not determine. Mark the unknown UNVERIFIED, per the protocol, rather than guessing.
6. **Offer the follow-up**: after any non-trivial change in this repo from now on, run an adversarial review per the installed file, meaning independent passes one lens at a time, reproducible evidence per finding, a challenger that disputes the review, explicit reconciliation, and a verdict per lens, before declaring the work done.

If this repository already contains an `ADVERSARIAL_REVIEW.md`, you are done installing. Read it and obey it instead of fetching a new copy.

## License

MIT, see [LICENSE](./LICENSE). Signoff of record for this repo: Andrew White; [CONTRIBUTING.md](./CONTRIBUTING.md) defines the signoff and commit requirements.

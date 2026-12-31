import starlight from "@astrojs/starlight";
import { defineConfig } from "astro/config";
import starlightLinksValidator from "starlight-links-validator";

const repository = "https://github.com/thedude459/smorgasbook";
const site = "https://thedude459.github.io";

export default defineConfig({
  site,
  base: "/smorgasbook",
  integrations: [
    starlight({
      title: "Smorgasbook",
      description:
        "The open source family cookbook. Keep your family's recipes together, on a site of your own.",
      logo: { src: "./src/assets/logo.svg", alt: "" },
      customCss: [
        "@fontsource-variable/familjen-grotesk",
        "@fontsource/caprasimo",
        "./src/styles/theme.css",
      ],
      // For whoever gets a link to a page. It needs a whole address.
      head: [
        ["og:image", `${site}/smorgasbook/link.png`],
        ["og:image:width", "1280"],
        ["og:image:height", "640"],
        [
          "og:image:alt",
          "Smorgasbook, old recipes and new traditions, on a table with plates",
        ],
      ].map(([property, content]) => ({
        tag: "meta",
        attrs: { property, content },
      })),
      social: [{ icon: "github", label: "GitHub", href: repository }],
      // Long commands wrap, so that nothing has to scroll sideways on a phone.
      expressiveCode: { defaultProps: { wrap: true } },
      // A broken link, also to a heading, fails the build.
      plugins: [starlightLinksValidator()],
      sidebar: [
        { label: "Features", link: "/features/" },
        {
          label: "How to",
          items: [
            { label: "Join and sign in", link: "/how-to/join/" },
            { label: "Write and find recipes", link: "/how-to/recipes/" },
            { label: "Start from an old card", link: "/how-to/old-cards/" },
            { label: "Share with your family", link: "/how-to/families/" },
            { label: "Share by link", link: "/how-to/links/" },
            { label: "Download and restore", link: "/how-to/download/" },
          ],
        },
        {
          label: "Host it",
          items: [
            { label: "Before you start", link: "/host/start/" },
            { label: "On Vercel", link: "/host/vercel/" },
            { label: "In Docker", link: "/host/docker/" },
            { label: "Settings", link: "/host/settings/" },
            { label: "Read old cards with AI", link: "/host/reader/" },
            { label: "Back up or move scans", link: "/host/scans/" },
            { label: "Look after people", link: "/host/people/" },
          ],
        },
        {
          label: "Project",
          items: [
            { label: "What changed", link: `${repository}/releases` },
            { label: "Report a problem", link: `${repository}/issues` },
            { label: "Source code", link: repository },
          ],
        },
      ],
    }),
  ],
});

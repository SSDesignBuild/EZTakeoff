# EZTakeoff artwork

The owner supplied these two JPEGs on December 2, 2026. The originals are stored here alongside the application source. Vite serves the resized copies in `public/brand`.

| Source file | Dimensions | SHA-256 |
| --- | --- | --- |
| `originals/eztakeoff-logo.jpg` | 1774 × 887 | `4ba29cdd0f2ef83f8714b6b9fdc9f7b6233a98ee2e4b1e6273baf06ba0f12378` |
| `originals/eztakeoff-app-icon.jpg` | 1254 × 1254 | `b7d99e8ee08cdb979b0de1a03f9adf56133a2a6e4712e4cd05f91ef4591ed387` |

The in-app mark is a 540 × 270 JPEG. The app icon supplies the 32 px favicon, the 180 px Apple touch icon, and the 192 and 512 px manifest icons. The assets were resized with Windows System.Drawing using bicubic interpolation.

Safari uses the Apple touch icon when both icon declarations are present. The web app manifest sets the launch URL to the workspace chooser and requests a standalone window. [WebKit Home Screen web app behavior](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/) · [Chrome installable manifest requirements](https://developer.chrome.com/docs/lighthouse/pwa/installable-manifest)

On an iPhone or iPad, open the EZTakeoff home page in Safari, choose **Share → Add to Home Screen**, and enable **Open as Web App** if Safari shows the option.

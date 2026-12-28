const express = require('express');
const { mdToPdf } = require('md-to-pdf');
const path = require('path');
const { safeOptions } = require('./safe');

const app = express();
// Use the PORT environment variable provided by Render, with a fallback for local development
const port = process.env.PORT || 3000;

app.use(express.json({ limit: '20mb' }));
app.use(express.static('public'));

app.post('/generate-pdf', async (req, res) => {
    const { markdown, theme, compact } = req.body;

    if (!markdown) {
        return res.status(400).send({ error: 'Markdown content is required.' });
    }

    // Validate the theme and construct the path to the CSS file
    const allowedThemes = ['light', 'academic', 'blueprint', 'forest', 'plum', 'swiss', 'resume'];
    const safeTheme = allowedThemes.includes(theme) ? theme : 'light'; // Default to 'light'
    const cssPath = path.resolve(__dirname, 'public', 'themes', `${safeTheme}.css`);
    const compactCssPath = compact ? path.resolve(__dirname, 'public', 'themes', 'compact.css') : null;

    try {
        // Use md-to-pdf to generate the PDF buffer
        const pdf = await mdToPdf(
            { content: markdown },
            {
                // Empty basedir, no front-matter config, and no raw HTML that embeds or loads content
                ...safeOptions,

                // Stylesheet for the PDF
                stylesheet: compact ? [cssPath, compactCssPath] : [cssPath],

                // PDF layout options
                pdf_options: {
                    format: 'A4',
                    margin: {
                        top: '0.25in',
                        right: '0.5in',
                        bottom: '0.25in',
                        left: '0.5in',
                    },
                    printBackground: true,
                },

                // The Docker image points Puppeteer at its own Chromium with PUPPETEER_EXECUTABLE_PATH.
                // Arguments for running in a sandboxed, containerized environment:
                launch_options: {
                    args: [
                        '--no-sandbox',
                        '--disable-setuid-sandbox',
                        '--disable-dev-shm-usage',
                        // the PDF needs no scripts, so none can run even if one slips past the sanitizer
                        '--blink-settings=scriptEnabled=false',
                    ],
                },
            }
        );

        if (pdf && pdf.content) {
            res.setHeader('Content-Type', 'application/pdf');
            res.setHeader('Content-Disposition', 'attachment; filename=document.pdf');
            res.setHeader('Content-Length', pdf.content.length);
            res.end(pdf.content);
        } else {
            throw new Error('PDF generation returned empty content.');
        }

    } catch (err) {
        console.error('Error generating PDF:', err);
        res.status(500).send({ error: 'Failed to generate PDF. Check server logs for details.' });
    }
});

app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(port, () => {
    // The 0.0.0.0 is important for Render to bind correctly
    console.log(`Markdown to PDF server listening on port ${port}`);
});
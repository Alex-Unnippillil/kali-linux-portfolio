import Document, { Html, Head, Main, NextScript } from 'next/document';

class MyDocument extends Document {
  /**
   * @param {import('next/document').DocumentContext} ctx
   */
  static async getInitialProps(ctx) {
    const initial = await Document.getInitialProps(ctx);
    const nonce = ctx?.res?.getHeader?.('x-csp-nonce');
    return { ...initial, nonce };
  }

  render() {
    const { nonce } = this.props;
    return (
      <Html lang="en" data-csp-nonce={nonce}>
        <Head>
          <link rel="icon" href="/favicon.ico" />
          <link rel="manifest" href="/manifest.webmanifest" />
          <meta name="theme-color" content="#0f1317" />
          <meta name="kali-build-revision" content={process.env.NEXT_PUBLIC_BUILD_ID || 'development'} />
          {/* eslint-disable-next-line @next/next/no-sync-scripts */}
          <script nonce={nonce} src="/theme.js" />
        </Head>
        <body>
          <a href="#main-content" className="sr-only focus:not-sr-only">
            Skip to content
          </a>
          <header />
          <main id="main-content">
            <Main />
          </main>
          <footer />
          <NextScript nonce={nonce} />
        </body>
      </Html>
    );
  }
}

export default MyDocument;

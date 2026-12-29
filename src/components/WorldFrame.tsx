import { Component, Suspense, useMemo } from "react";
import type { ErrorInfo, ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Actions, Button, Notice, StageWorld } from "@kit/index";
import { useCameraDock } from "@/components/CameraTools";
import { webglAvailable } from "@/lib/webgl";
import { CameraControlContext } from "@/world/cameraContext";

/** what the world's own code throws is caught here, so the page around it stays and says so */
class WorldBoundary extends Component<{ failed: (reset: () => void) => ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(error, info.componentStack);
  }

  render() {
    return this.state.failed ? this.props.failed(() => this.setState({ failed: false })) : this.props.children;
  }
}

/**
 * the place of the world on a page with a task or a panel. the world, when a page has one, is its child: it loads
 * on demand, and while it loads, when the browser cannot draw it, when it breaks, and while the page has none yet,
 * the place holds a notice that says so. it is never empty. `overlay` lies over whatever is in the place, the world or
 * its notice: the line a lesson writes over its picture. when there is a world, the panel of the camera's buttons lies over
 * it, and what the buttons say (the call that brings the camera home) reaches the world through its
 * context. the camera has no tools to choose, so the frame is the same on every screen.
 * `bare` takes everything off the picture: neither the overlay nor the buttons of the camera are there.
 */
export function WorldFrame({ children, overlay, bare = false }: { children?: ReactNode; overlay?: ReactNode; bare?: boolean }) {
  const { t } = useTranslation();
  const available = useMemo(() => webglAvailable(), []);
  const dock = useCameraDock();
  const loading = <Notice title={t("world.loading")} />;

  let shown: ReactNode;
  if (!available) {
    shown = <Notice title={t("world.unavailable.title")}>{t("world.unavailable.text")}</Notice>;
  } else if (children) {
    shown = (
      <WorldBoundary
        failed={(reset) => (
          <Notice
            role="alert"
            tone="destructive"
            title={t("state.error.title")}
            actions={
              <Actions>
                <Button onClick={reset}>{t("state.error.retry")}</Button>
              </Actions>
            }
          >
            {t("state.error.text")}
          </Notice>
        )}
      >
        <Suspense fallback={loading}>{children}</Suspense>
      </WorldBoundary>
    );
  } else {
    shown = <Notice title={t("world.empty.title")}>{t("world.empty.text")}</Notice>;
  }

  return (
    <CameraControlContext.Provider value={dock.state}>
      <StageWorld role="region" aria-label={t("world.label")}>
        {shown}
        {bare ? null : overlay}
        {available && children && !bare ? dock.toolbar : null}
      </StageWorld>
    </CameraControlContext.Provider>
  );
}

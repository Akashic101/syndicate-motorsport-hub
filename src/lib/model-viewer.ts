// <model-viewer> (Google's web component for glTF models) shows the championship trophies.
// It's big, so it's loaded in the browser only, the first time a trophy is on the page.
// The trophies are Draco-compressed: the decoder comes from this site (static/draco, copied
// from three/examples/jsm/libs/draco/gltf), not from Google's CDN.

let loading: Promise<void> | undefined;

export function loadModelViewer(): Promise<void> {
	loading ??= (async () => {
		// Must be set before the element is defined (see model-viewer's features/loading).
		const global = self as unknown as { ModelViewerElement?: Record<string, unknown> };
		global.ModelViewerElement = { ...global.ModelViewerElement, dracoDecoderLocation: '/draco/' };
		await import('@google/model-viewer');
	})();
	return loading;
}

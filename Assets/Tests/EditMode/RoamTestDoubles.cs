using System;
using System.Collections;
using System.Collections.Generic;
using System.IO;
using System.Text;
using Framework.Runtime.Foundation;
using Framework.Runtime.Roam;
using UnityEngine;

namespace Framework.Tests.EditMode
{
    internal sealed class RoamRecordingSceneLoader : ISceneLoader
    {
        // 公开参数
        public readonly List<string> Operations = new List<string>();
        public readonly List<string> Loaded = new List<string>();
        public readonly List<string> Unloaded = new List<string>();
        public readonly HashSet<string> FailLoadPaths = new HashSet<string>(StringComparer.Ordinal);
        public readonly HashSet<string> FailUnloadPaths = new HashSet<string>(StringComparer.Ordinal);

        // 公开方法
        public IEnumerator LoadAsync(string sceneNameOrPath, SceneLoadMode mode, Action<bool, string> complete)
        {
            Operations.Add("load:" + sceneNameOrPath);
            if (FailLoadPaths.Contains(sceneNameOrPath))
            {
                complete(false, "simulated load failure: " + sceneNameOrPath);
                yield break;
            }

            Loaded.Add(sceneNameOrPath);
            complete(true, null);
            yield break;
        }

        public IEnumerator UnloadAsync(string sceneNameOrPath, Action<bool, string> complete)
        {
            Operations.Add("unload:" + sceneNameOrPath);
            if (FailUnloadPaths.Contains(sceneNameOrPath))
            {
                complete(false, "simulated unload failure: " + sceneNameOrPath);
                yield break;
            }

            Unloaded.Add(sceneNameOrPath);
            complete(true, null);
            yield break;
        }
    }

    internal sealed class RoamRecordingAssetProvider : IAssetProvider
    {
        // 公开参数
        public readonly Dictionary<string, AssetLoadPayload> Payloads =
            new Dictionary<string, AssetLoadPayload>(StringComparer.Ordinal);
        public readonly Dictionary<string, Func<AssetLoadPayload>> Factories =
            new Dictionary<string, Func<AssetLoadPayload>>(StringComparer.Ordinal);
        public readonly Dictionary<string, int> LoadCounts = new Dictionary<string, int>(StringComparer.Ordinal);
        public readonly List<string> RequestedKeys = new List<string>();

        // 公开方法
        public bool Supports(AssetCategory category)
        {
            return category == AssetCategory.Texture || category == AssetCategory.Text || category == AssetCategory.Model;
        }

        public CoroutineOperation<AssetLoadPayload> Load(AssetRequest request)
        {
            RequestedKeys.Add(request.AssetKey);
            int count;
            LoadCounts.TryGetValue(request.AssetKey, out count);
            LoadCounts[request.AssetKey] = count + 1;
            Func<AssetLoadPayload> factory;
            if (Factories.TryGetValue(request.AssetKey, out factory))
            {
                return CoroutineOperation<AssetLoadPayload>.Completed(factory());
            }

            AssetLoadPayload payload;
            if (!Payloads.TryGetValue(request.AssetKey, out payload))
            {
                payload = null;
            }

            return CoroutineOperation<AssetLoadPayload>.Completed(payload);
        }
    }

    internal sealed class RoamFakeCameraService : ICameraService
    {
        // 公开参数
        public Camera CameraValue;
        public string KeyValue = "Main";
        public FoundationServiceState StateValue = FoundationServiceState.Ready;

        public Camera MainCamera
        {
            get { return CameraValue; }
        }

        public string ActiveCameraKey
        {
            get { return KeyValue; }
        }

        public string ServiceName
        {
            get { return "Camera"; }
        }

        public int InitializationOrder
        {
            get { return 40; }
        }

        public FoundationServiceState LifecycleState
        {
            get { return StateValue; }
        }

        public event Action<CameraChangedEventArgs> ActiveCameraChanged
        {
            add { }
            remove { }
        }

        // 公开方法
        public void Initialize()
        {
            StateValue = FoundationServiceState.Ready;
        }

        public void Shutdown()
        {
            StateValue = FoundationServiceState.Disposed;
        }

        public void RegisterCamera(string cameraKey, Camera camera)
        {
        }

        public void SetActiveCamera(string cameraKey, CameraBlend blend = default(CameraBlend))
        {
        }

        public void SetBackground(CameraBackground background)
        {
        }

        public CameraBackground GetBackground()
        {
            return default(CameraBackground);
        }
    }

    internal sealed class RoamFakeInputService : IInputService
    {
        // 公开参数
        public PointerSnapshot PointerValue = new PointerSnapshot(Vector2.zero, false, false, false);
        public KeyboardSnapshot KeyboardValue = new KeyboardSnapshot(null, null);
        public CameraControlSuite SuiteValue;
        public FoundationServiceState StateValue = FoundationServiceState.Ready;
        public readonly List<CameraControlSuite> SuiteHistory = new List<CameraControlSuite>();

        public RoamFakeInputService(CameraControlSuite initialSuite)
        {
            SuiteValue = initialSuite;
        }

        public PointerSnapshot Pointer
        {
            get { return PointerValue; }
        }

        public KeyboardSnapshot Keyboard
        {
            get { return KeyboardValue; }
        }

        public CameraControlSuite ActiveCameraControlSuite
        {
            get { return SuiteValue; }
        }

        public string ServiceName
        {
            get { return "Input"; }
        }

        public int InitializationOrder
        {
            get { return 50; }
        }

        public FoundationServiceState LifecycleState
        {
            get { return StateValue; }
        }

        public event Action<InteractionEvent> Interaction
        {
            add { }
            remove { }
        }

        // 公开方法
        public void Initialize()
        {
            StateValue = FoundationServiceState.Ready;
        }

        public void Shutdown()
        {
            StateValue = FoundationServiceState.Disposed;
        }

        public void RegisterInteractable(IInteractable target)
        {
        }

        public void UnregisterInteractable(IInteractable target)
        {
        }

        public void SetCameraControlSuite(CameraControlSuite suite)
        {
            SuiteValue = suite;
            SuiteHistory.Add(suite);
        }

        public bool TryPickInteractable(Vector2 screenPosition, out IInteractable target)
        {
            target = null;
            return false;
        }
    }

    internal sealed class RoamTestEnvironment : IDisposable
    {
        // 公开参数
        public readonly FakeTextSource TextSource = new FakeTextSource();
        public readonly FakeUserDataStore UserData = new FakeUserDataStore();
        public readonly RoamRecordingSceneLoader SceneLoader = new RoamRecordingSceneLoader();
        public readonly RoamRecordingAssetProvider AssetProvider = new RoamRecordingAssetProvider();
        public readonly DiagnosticLogger Logger = new DiagnosticLogger();
        public readonly GameObject Host;
        public readonly FoundationDataService Data;
        public readonly FoundationAssetService Assets;
        public readonly FoundationSceneService Scenes;
        public bool IsDisposed;

        public RoamTestEnvironment()
        {
            Host = new GameObject("RoamTestServices");
            Data = Host.AddComponent<FoundationDataService>();
            Assets = Host.AddComponent<FoundationAssetService>();
            Scenes = Host.AddComponent<FoundationSceneService>();
            Data.SetDependencies(TextSource, UserData, Logger);
            Assets.AddProvider(AssetProvider);
            Assets.SetDependencies(Logger);
            Scenes.SetDependencies(SceneLoader, Logger);
            Data.Initialize();
            Assets.Initialize();
            Scenes.Initialize();
        }

        // 公开方法
        public void UseRealCatalog()
        {
            TextSource.Files[RoamSceneDataValidator.DataRelativePath] = ReadRealCatalog();
        }

        public void UseCatalog(string json)
        {
            TextSource.Files[RoamSceneDataValidator.DataRelativePath] = json;
        }

        public void RegisterDemoAssetPayloads()
        {
            RegisterTexture("Roam/Exhibits/gallery_hall_a.png");
            RegisterTexture("Roam/Exhibits/gallery_hall_b.png");
            RegisterTexture("Roam/Exhibits/annex_relic.png");
            RegisterText("Roam/Boards/gallery_board_a.txt", "board a");
            RegisterText("Roam/Boards/gallery_board_b.txt", "board b");
            RegisterText("Roam/Boards/annex_board.txt", "board c");
        }

        public void RegisterTexture(string key)
        {
            AssetProvider.Factories[key] = () => new AssetLoadPayload(null, null, new Texture2D(2, 2));
        }

        public void RegisterText(string key, string text)
        {
            AssetProvider.Factories[key] = () => new AssetLoadPayload(null, text, null);
        }

        public RoamSession CreateSession(ICameraService camera = null, IInputService input = null,
            bool attachCameraController = false)
        {
            return new RoamSession(Data, Scenes, Assets, camera, input, Logger, attachCameraController);
        }

        public void Dispose()
        {
            if (IsDisposed)
            {
                return;
            }

            IsDisposed = true;
            Data.Shutdown();
            Assets.Shutdown();
            Scenes.Shutdown();
            UnityEngine.Object.DestroyImmediate(Host);
        }

        // 静态方法
        public static string ReadRealCatalog()
        {
            var path = Path.Combine(Application.dataPath, "StreamingAssets", "Data", "roam-scenes.json");
            return File.ReadAllText(path, new UTF8Encoding(false));
        }

        public static RoamScenesDocument ParseRealCatalog()
        {
            return JsonUtility.FromJson<RoamScenesDocument>(ReadRealCatalog());
        }
    }
}

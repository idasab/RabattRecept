import UIKit
import Capacitor

class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions) {
        guard let windowScene = scene as? UIWindowScene else { return }

        window = UIWindow(windowScene: windowScene)
        // ViewController och inte CAPBridgeViewController: det är den som
        // anmäler läsaren, och den här raden avgör saken helt och hållet.
        // Scenen får en vy ur Main.storyboard innan metoden körs — det står
        // UISceneStoryboardFile i Info.plist — men fönstret byts ut mot ett
        // eget på raden ovanför, så storyboardens vy används aldrig till
        // något. Står det CAPBridgeViewController här finns ingen läsare i
        // appen, hur rätt storyboarden än pekar.
        window?.rootViewController = ViewController()
        window?.makeKeyAndVisible()

        SceneDelegateProxy.shared.scene(scene, willConnectTo: session, options: connectionOptions)
    }

    func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
        SceneDelegateProxy.shared.scene(scene, openURLContexts: URLContexts)
    }

    func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
        SceneDelegateProxy.shared.scene(scene, continue: userActivity)
    }
}

using Framework.Runtime.Foundation;
using NUnit.Framework;
using UnityEngine;
using UnityEngine.InputSystem;

namespace Framework.Tests.EditMode
{
    public sealed class FoundationInputSystemTests : InputTestFixture
    {
        // 公开方法
        [Test]
        public void T_IN_05_InputSystemPollSourceMapsMouseAndKeyboard()
        {
            var source = new InputSystemPollSource();

            var emptyPointer = source.Pointer;
            Assert.AreEqual(Vector2.zero, emptyPointer.Position);
            Assert.IsFalse(emptyPointer.DownThisFrame);
            Assert.IsFalse(emptyPointer.UpThisFrame);
            Assert.IsFalse(emptyPointer.Held);
            Assert.IsFalse(source.Keyboard.WasPressed(KeyCode.A));
            Assert.IsFalse(source.Keyboard.IsHeld(KeyCode.A));

            var mouse = InputSystem.AddDevice<Mouse>();
            var keyboard = InputSystem.AddDevice<Keyboard>();

            Set(mouse.position, new Vector2(120f, 80f));
            Press(mouse.leftButton);
            var pointer = source.Pointer;
            Assert.AreEqual(new Vector2(120f, 80f), pointer.Position);
            Assert.IsTrue(pointer.DownThisFrame);
            Assert.IsFalse(pointer.UpThisFrame);
            Assert.IsTrue(pointer.Held);

            Press(keyboard.aKey);
            var pressedKeyboard = source.Keyboard;
            Assert.IsTrue(pressedKeyboard.WasPressed(KeyCode.A));
            Assert.IsTrue(pressedKeyboard.IsHeld(KeyCode.A));

            Press(keyboard.digit1Key);
            var digitKeyboard = source.Keyboard;
            Assert.IsFalse(digitKeyboard.WasPressed(KeyCode.A));
            Assert.IsTrue(digitKeyboard.IsHeld(KeyCode.A));
            Assert.IsTrue(digitKeyboard.WasPressed(KeyCode.Alpha1));

            Press(keyboard.leftShiftKey);
            var heldKeyboard = source.Keyboard;
            Assert.IsFalse(heldKeyboard.WasPressed(KeyCode.A));
            Assert.IsTrue(heldKeyboard.IsHeld(KeyCode.A));
            Assert.IsFalse(heldKeyboard.WasPressed(KeyCode.Alpha1));
            Assert.IsTrue(heldKeyboard.IsHeld(KeyCode.Alpha1));
            Assert.IsTrue(heldKeyboard.WasPressed(KeyCode.LeftShift));
            Assert.IsTrue(heldKeyboard.IsHeld(KeyCode.LeftShift));

            Release(mouse.leftButton);
            var releasedPointer = source.Pointer;
            Assert.IsFalse(releasedPointer.DownThisFrame);
            Assert.IsTrue(releasedPointer.UpThisFrame);
            Assert.IsFalse(releasedPointer.Held);

            Release(keyboard.aKey);
            var releasedKeyboard = source.Keyboard;
            Assert.IsFalse(releasedKeyboard.WasPressed(KeyCode.A));
            Assert.IsFalse(releasedKeyboard.IsHeld(KeyCode.A));
            Assert.IsTrue(releasedKeyboard.IsHeld(KeyCode.Alpha1));
            Assert.IsTrue(releasedKeyboard.IsHeld(KeyCode.LeftShift));
        }
    }
}

define([], function () {
    let cardClickHandle;

    return {
        bindCardClicks: function (container, handler) {
            if (cardClickHandle) {
                cardClickHandle.detach();
            }
            cardClickHandle = container.delegate("click", handler, ".card");
        },

        click: function (e, Solitaire) {
            const card = e.target && e.target.getData("target");

            if (!card || card.dragging) {
                return;
            }

            card.dragging = false;
            card.turnOver(e);
            Solitaire.moves.reverse();
            Solitaire.endTurn();
            e.preventDefault();
        },

        clickEmptyDeck: function (Solitaire, Game) {
            Game.redeal();
            Solitaire.moves.reverse();
            Solitaire.endTurn();
        },
    };
});
class FallenlandDeliveryManager;

class FallenlandAckCallback : RestCallback
{
	bool m_Done;

	override void OnSuccess(string data, int dataSize)
	{
		m_Done = true;
		Print("[FallenlandBridge] Reward acknowledgement received.");
	}

	override void OnError(int errorCode)
	{
		m_Done = true;
		Print("[FallenlandBridge] Reward acknowledgement failed: " + errorCode);
	}

	override void OnTimeout()
	{
		m_Done = true;
		Print("[FallenlandBridge] Reward acknowledgement timed out.");
	}
}

class FallenlandRewardCallback : RestCallback
{
	FallenlandDeliveryManager m_Manager;
	PlayerIdentity m_Identity;
	string m_SteamId;
	bool m_Done;

	void FallenlandRewardCallback(FallenlandDeliveryManager manager, PlayerIdentity identity, string steamId)
	{
		m_Manager = manager;
		m_Identity = identity;
		m_SteamId = steamId;
	}

	override void OnSuccess(string data, int dataSize)
	{
		if (m_Manager)
			m_Manager.ProcessPendingReward(this, data);
		m_Done = true;
	}

	override void OnError(int errorCode)
	{
		Print("[FallenlandBridge] Reward poll failed: " + errorCode);
		m_Done = true;
	}

	override void OnTimeout()
	{
		Print("[FallenlandBridge] Reward poll timed out.");
		m_Done = true;
	}
}

class FallenlandSpawnSetCallback : RestCallback
{
	FallenlandDeliveryManager m_Manager;
	PlayerIdentity m_Identity;
	PlayerBase m_Player;
	string m_SteamId;
	bool m_Done;

	void FallenlandSpawnSetCallback(FallenlandDeliveryManager manager, PlayerIdentity identity, PlayerBase player, string steamId)
	{
		m_Manager = manager;
		m_Identity = identity;
		m_Player = player;
		m_SteamId = steamId;
	}

	override void OnSuccess(string data, int dataSize)
	{
		if (m_Manager)
			m_Manager.ProcessSpawnSet(this, data);
		m_Done = true;
	}

	override void OnError(int errorCode)
	{
		Print("[FallenlandBridge] Spawn-set check failed: " + errorCode);
		m_Done = true;
	}

	override void OnTimeout()
	{
		Print("[FallenlandBridge] Spawn-set check timed out.");
		m_Done = true;
	}
}

class FallenlandDeliveryManager
{
	protected ref array<ref FallenlandRewardCallback> m_Requests = new array<ref FallenlandRewardCallback>;
	protected ref array<ref FallenlandSpawnSetCallback> m_SpawnSetRequests = new array<ref FallenlandSpawnSetCallback>;
	protected ref array<ref FallenlandAckCallback> m_Acknowledgements = new array<ref FallenlandAckCallback>;
	protected ref array<string> m_ActiveSteamIds = new array<string>;
	protected ref array<string> m_HandledRewardIds = new array<string>;
	protected const string API_ROOT = "http://127.0.0.1:3001/";

	void Start()
	{
		if (!GetRestApi())
			CreateRestApi();

		if (GetRestApi())
		{
			GetGame().GetCallQueue(CALL_CATEGORY_SYSTEM).CallLater(PollOnlinePlayers, 5000, true);
			Print("[FallenlandBridge] Local delivery polling started.");
		}
		else
		{
			Print("[FallenlandBridge] Could not create the REST API.");
		}
	}

	void PollOnlinePlayers()
	{
		if (!GetGame().IsServer() || !GetRestApi())
			return;

		for (int i = m_Requests.Count() - 1; i >= 0; i--)
		{
			if (m_Requests[i].m_Done)
			{
				m_ActiveSteamIds.RemoveItem(m_Requests[i].m_SteamId);
				m_Requests.Remove(i);
			}
		}

		for (int j = m_Acknowledgements.Count() - 1; j >= 0; j--)
		{
			if (m_Acknowledgements[j].m_Done)
				m_Acknowledgements.Remove(j);
		}

		for (int k = m_SpawnSetRequests.Count() - 1; k >= 0; k--)
		{
			if (m_SpawnSetRequests[k].m_Done)
				m_SpawnSetRequests.Remove(k);
		}

		array<PlayerIdentity> identities = new array<PlayerIdentity>;
		GetGame().GetPlayerIndentities(identities);
		foreach (PlayerIdentity identity : identities)
		{
			if (!identity)
				continue;

			string steamId = identity.GetPlainId();
			if (steamId.Length() != 17 || m_ActiveSteamIds.Find(steamId) >= 0)
				continue;

			ref FallenlandRewardCallback callback = new FallenlandRewardCallback(this, identity, steamId);
			m_Requests.Insert(callback);
			m_ActiveSteamIds.Insert(steamId);
			RestContext context = GetRestApi().GetRestContext(API_ROOT);
			context.GET(callback, "api/game/pending/" + steamId);
		}
	}

	void RequestSpawnKit(PlayerIdentity identity, PlayerBase player)
	{
		if (!identity || !player || !GetRestApi())
			return;

		string steamId = identity.GetPlainId();
		if (steamId.Length() != 17)
			return;

		ref FallenlandSpawnSetCallback callback = new FallenlandSpawnSetCallback(this, identity, player, steamId);
		m_SpawnSetRequests.Insert(callback);
		RestContext context = GetRestApi().GetRestContext(API_ROOT);
		context.GET(callback, "api/game/sets/" + steamId);
	}

	void ProcessSpawnSet(FallenlandSpawnSetCallback callback, string data)
	{
		if (!callback || !callback.m_Identity || !callback.m_Player || !callback.m_Player.IsAlive())
			return;
		if (callback.m_Identity.GetPlayer() != callback.m_Player || !callback.m_Player.GetIdentity() || callback.m_Player.GetIdentity().GetPlainId() != callback.m_SteamId)
			return;

		data.Replace("\r", "");
		if (data.IndexOf("rudik|") != 0)
			return;

		PlayerBase player = callback.m_Player;
		player.RemoveAllItems();
		EntityAI item;
		item = player.GetInventory().CreateAttachment("MilitaryBeret_CDF");
		if (!item) Print("[FallenlandBridge] Could not equip MilitaryBeret_CDF.");
		item = player.GetInventory().CreateAttachment("MilitaryBoots_Redpunk");
		if (!item) Print("[FallenlandBridge] Could not equip MilitaryBoots_Redpunk.");
		item = player.GetInventory().CreateAttachment("M16A2");
		if (!item) item = player.GetInventory().CreateInInventory("M16A2");
		if (!item) Print("[FallenlandBridge] Could not equip M16A2.");
		if (!player.GetInventory().CreateInInventory("Rag")) Print("[FallenlandBridge] Could not add first Rag.");
		if (!player.GetInventory().CreateInInventory("Rag")) Print("[FallenlandBridge] Could not add second Rag.");
		if (!player.GetInventory().CreateInInventory("DonerKnife")) Print("[FallenlandBridge] Could not add DonerKnife.");
		Print("[FallenlandBridge] Rudik Set replaced the vanilla spawn loadout for " + callback.m_SteamId);
	}

	void ProcessPendingReward(FallenlandRewardCallback callback, string data)
	{
		if (!callback || !callback.m_Identity || !callback.m_Identity.GetPlayer())
			return;

		PlayerBase player = PlayerBase.Cast(callback.m_Identity.GetPlayer());
		if (!player || !player.GetIdentity() || player.GetIdentity().GetPlainId() != callback.m_SteamId)
			return;

		data.Replace("\r", "");
		array<string> lines = new array<string>;
		data.Split("\n", lines);
		foreach (string line : lines)
		{
			int firstSeparator = line.IndexOf("|");
			if (firstSeparator != 24)
				continue;

			string rewardId = line.Substring(0, firstSeparator);
			string remainder = line.Substring(firstSeparator + 1, line.Length() - firstSeparator - 1);
			int secondSeparator = remainder.IndexOf("|");
			if (secondSeparator < 1)
				continue;

			string rewardType = remainder.Substring(0, secondSeparator);
			string className = remainder.Substring(secondSeparator + 1, remainder.Length() - secondSeparator - 1);
			if (m_HandledRewardIds.Find(rewardId) >= 0)
				continue;

			if (rewardType == "ITEM" && IsSupportedItem(className))
			{
				EntityAI item = player.GetInventory().CreateInInventory(className);
				if (!item)
				{
					Print("[FallenlandBridge] Inventory is full; item remains queued: " + className);
					continue;
				}
				QueueAcknowledgement(callback.m_SteamId, rewardId);
				Print("[FallenlandBridge] Item delivered to the linked player: " + className);
			}
			else if (rewardType == "VEHICLE" && IsSupportedVehicle(className))
			{
				vector spawnPosition = player.GetPosition() + player.GetDirection() * 5.0;
				EntityAI vehicle = EntityAI.Cast(GetGame().CreateObjectEx(className, spawnPosition, ECE_PLACE_ON_SURFACE));
				if (!vehicle)
				{
					Print("[FallenlandBridge] Could not spawn vehicle: " + className);
					continue;
				}
				vehicle.SetOrientation(player.GetOrientation());
				QueueAcknowledgement(callback.m_SteamId, rewardId);
				Print("[FallenlandBridge] Vehicle spawned near the linked player: " + className);
			}
		}
	}

	bool IsSupportedVehicle(string className)
	{
		return className == "Offroad_02" || className == "Hatchback_02" || className == "OffroadHatchback" || className == "Sedan_02" || className == "CivilianSedan" || className == "Truck_01_Covered";
	}

	bool IsSupportedItem(string className)
	{
		return className == "WoodAxe" || className == "MilitaryBeret_CDF" || className == "MilitaryBoots_Redpunk" || className == "M16A2" || className == "Rag" || className == "DonerKnife";
	}

	void QueueAcknowledgement(string steamId, string rewardId)
	{
		m_HandledRewardIds.Insert(rewardId);
		ref FallenlandAckCallback acknowledgement = new FallenlandAckCallback;
		m_Acknowledgements.Insert(acknowledgement);
		RestContext context = GetRestApi().GetRestContext(API_ROOT);
		context.SetHeader("application/json");
		context.POST(acknowledgement, "api/game/claim/" + rewardId, "{\"steamId\":\"" + steamId + "\"}");
	}
}

void main()
{
	//INIT ECONOMY--------------------------------------
	Hive ce = CreateHive();
	if ( ce )
		ce.InitOffline();

	//DATE RESET AFTER ECONOMY INIT-------------------------
	int year, month, day, hour, minute;
	int reset_month = 9, reset_day = 20;
	GetGame().GetWorld().GetDate(year, month, day, hour, minute);

	if ((month == reset_month) && (day < reset_day))
	{
		GetGame().GetWorld().SetDate(year, reset_month, reset_day, hour, minute);
	}
	else
	{
		if ((month == reset_month + 1) && (day > reset_day))
		{
			GetGame().GetWorld().SetDate(year, reset_month, reset_day, hour, minute);
		}
		else
		{
			if ((month < reset_month) || (month > reset_month + 1))
			{
				GetGame().GetWorld().SetDate(year, reset_month, reset_day, hour, minute);
			}
		}
	}
}

class CustomMission: MissionServer
{
	protected ref FallenlandDeliveryManager m_FallenlandDelivery;

	override void OnInit()
	{
		super.OnInit();
		m_FallenlandDelivery = new FallenlandDeliveryManager;
		m_FallenlandDelivery.Start();
	}

	override PlayerBase OnClientNewEvent(PlayerIdentity identity, vector pos, ParamsReadContext ctx)
	{
		PlayerBase player = super.OnClientNewEvent(identity, pos, ctx);
		if (m_FallenlandDelivery)
			m_FallenlandDelivery.RequestSpawnKit(identity, player);
		return player;
	}

	void SetRandomHealth(EntityAI itemEnt)
	{
		if ( itemEnt )
		{
			float rndHlt = Math.RandomFloat( 0.45, 0.65 );
			itemEnt.SetHealth01( "", "", rndHlt );
		}
	}

	override PlayerBase CreateCharacter(PlayerIdentity identity, vector pos, ParamsReadContext ctx, string characterName)
	{
		Entity playerEnt;
		playerEnt = GetGame().CreatePlayer( identity, characterName, pos, 0, "NONE" );
		Class.CastTo( m_player, playerEnt );

		GetGame().SelectPlayer( identity, m_player );

		return m_player;
	}

	override void StartingEquipSetup(PlayerBase player, bool clothesChosen)
	{
		EntityAI itemClothing;
		EntityAI itemEnt;
		ItemBase itemBs;
		float rand;

		itemClothing = player.FindAttachmentBySlotName( "Body" );
		if ( itemClothing )
		{
			SetRandomHealth( itemClothing );
			
			itemEnt = itemClothing.GetInventory().CreateInInventory( "BandageDressing" );
			player.SetQuickBarEntityShortcut(itemEnt, 2);
			
			string chemlightArray[] = { "Chemlight_White", "Chemlight_Yellow", "Chemlight_Green", "Chemlight_Red" };
			int rndIndex = Math.RandomInt( 0, 4 );
			itemEnt = itemClothing.GetInventory().CreateInInventory( chemlightArray[rndIndex] );
			SetRandomHealth( itemEnt );
			player.SetQuickBarEntityShortcut(itemEnt, 1);

			rand = Math.RandomFloatInclusive( 0.0, 1.0 );
			if ( rand < 0.35 )
				itemEnt = player.GetInventory().CreateInInventory( "Apple" );
			else if ( rand > 0.65 )
				itemEnt = player.GetInventory().CreateInInventory( "Pear" );
			else
				itemEnt = player.GetInventory().CreateInInventory( "Plum" );
			player.SetQuickBarEntityShortcut(itemEnt, 3);
			SetRandomHealth( itemEnt );
		}
		
		itemClothing = player.FindAttachmentBySlotName( "Legs" );
		if ( itemClothing )
			SetRandomHealth( itemClothing );
		
		itemClothing = player.FindAttachmentBySlotName( "Feet" );
	}
};

Mission CreateCustomMission(string path)
{
	return new CustomMission();
}

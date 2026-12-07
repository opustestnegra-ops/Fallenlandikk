class CfgPatches
{
	class RudikFallenShop_Scripts
	{
		units[] = {};
		weapons[] = {};
		requiredVersion = 0.1;
		requiredAddons[] = { "DZ_Data" };
	};
};

class CfgMods
{
	class RudikFallenShop
	{
		dir = "RudikFallenShop";
		name = "RudikFallenShop";
		type = "mod";
		dependencies[] = { "Mission" };

		class defs
		{
			class missionScriptModule
			{
				value = "";
				files[] = { "RudikFallenShop/Scripts/5_Mission" };
			};
		};
	};
};
